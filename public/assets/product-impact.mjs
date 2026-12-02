import { reconcileSourcedWeights } from './packaging-impact.mjs';

const WARM = 'https://www.epa.gov/system/files/documents/2023-12/warm_containers_packaging_and_non-durable_goods_materials_v16_dec.pdf';
const PLASTICS_GUIDE = 'https://www.naturvardsverket.se/globalassets/media/publikationer-pdf/7000/978-91-620-7075-5.pdf';
const MICROFIBERS = 'https://marinedebris.noaa.gov/what-are-microplastics-microfibers-0';
const MATERIALS_AT_SEA = 'https://marinedebris.noaa.gov/discover-marine-debris/mystery-how-long-until-it-s-gone';
const COMPOST = 'https://www.epa.gov/sustainable-management-food/composting';
const COMPOSTABLE_PLASTICS = 'https://www.epa.gov/trash-free-waters/frequently-asked-questions-about-plastic-recycling-and-composting';

const materials = [
  // EPA WARM v16 Exhibit 2-12. Convert metric tons CO₂e per short ton to g/g.
  { match: /^alumin(?:um|ium)(?: alloy)?$/i, rate: 7.48 * 1000000 / 907184.74,
    grade: 'Primary aluminum ingot', assumed: true, source: WARM },
  { match: /^(?:nylon ?66|nylon 6[,.]6|pa66|pa6[,.]6)$/i, rate: 6.4, grade: 'PA 6.6 nylon' },
  { match: /^(?:nylon ?6|pa6)$/i, rate: 6.5, grade: 'PA 6 nylon' },
  { match: /^(?:nylon|polyamide)$/i, rate: 6.4, grade: 'PA 6.6 nylon', assumed: true },
  { match: /^(?:pp|polypropylene)$/i, rate: 1.8, grade: 'Polypropylene' },
  { match: /^(?:pet|polyethylene terephthalate)$/i, rate: 2.8, grade: 'PET' },
  { match: /^(?:abs|acrylonitrile butadiene styrene)$/i, rate: 3.1, grade: 'ABS' },
];

const normalize = text => String(text || '').trim().toLowerCase();
const fabricMaterial = text => normalize(text).replace(/^100\s*%\s*/, '');
export const isNylon = text => /\b(?:nylon|polyamide|pa\s*6)/i.test(text || '');

export function modelProductComponents(findings = []) {
  const distinct = new Map(findings.filter(part => part.kind === 'productMaterial').map(part => [
    JSON.stringify([normalize(part.component), fabricMaterial(part.value)]), part,
  ]));
  return [...distinct.values()].map(part => {
    const related = findings.filter(item => normalize(item.component) === normalize(part.component));
    const material = fabricMaterial(part.value);
    const weights = reconcileSourcedWeights(related.filter(item => item.kind === 'productWeight' &&
      (item.scope !== 'similar_component' || fabricMaterial(item.material) === material))
      .map(item => ({ grams: item.weightG, scope: item.scope, url: item.url, basis: item.basis })));
    const conflictingMaterial = related.some(item => item.kind === 'productMaterial' &&
      fabricMaterial(item.value) !== fabricMaterial(part.value));
    const weightG = weights && !weights.modeled ? weights.low : null;
    const benchmark = materials.find(entry => entry.match.test(material));
    const nylon = isNylon(material);
    const areas = related.filter(item => item.kind === 'productFabricArea' && item.areaLow > 0 && item.areaHigh >= item.areaLow);
    const area = areas.find(item => item.scope === 'exact_item' || item.scope === 'exact_model') || areas[0];
    const densities = related.filter(item => item.kind === 'productFabricDensity' && isNylon(item.material) && item.densityGsm > 0);
    const researched = densities.filter(item => item.searched);
    const comparables = researched.length ? researched : densities;
    const values = comparables.map(item => item.densityGsm);
    const density = values.length ? { low: Math.min(...values), high: Math.max(...values) } : null;
    const fabricMass = nylon && area && density ? {
      low: area.areaLow * density.low,
      high: area.areaHigh * density.high,
      area,
      density,
      sources: [...new Set(comparables.map(item => item.url))],
    } : null;
    const modeledMass = !conflictingMaterial && !weightG ? weights || fabricMass : null;
    const massRange = modeledMass || (weightG ? { low: weightG, high: weightG } : null);
    const factor = benchmark && !conflictingMaterial ? {
      rate: benchmark.rate, grade: benchmark.grade, assumedGrade: Boolean(benchmark.assumed), source: benchmark.source || PLASTICS_GUIDE,
    } : null;
    return {
      component: part.component, material: part.value, materialSource: part.url, weightG, modeledMass,
      weightSource: related.find(item => item.kind === 'productWeight' &&
        item.scope !== 'similar_component' && item.weightG === weightG)?.url,
      factor,
      climate: factor && massRange ? {
        range: { low: massRange.low * factor.rate, high: massRange.high * factor.rate },
        grade: factor.grade,
        assumedGrade: factor.assumedGrade,
        basis: 'Raw material production only. Part fabrication, assembly, use and disposal are outside this estimate.',
        source: factor.source,
      } : null,
      persistence: nylon && !conflictingMaterial ? {
        detail: 'Nylon fabric can shed plastic microfibers. The shedding rate and time to fully break down are unverified for this item.',
        source: MICROFIBERS,
      } : null,
    };
  });
}

function classifyFate(material = '') {
  const words = material.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  const plastic = /\b(?:plastics?|pet|hdpe|ldpe|pp|pvc|abs|nylon|pa ?6|polyamide|polyester|polyethylene|polypropylene|film)\b/i.test(words);
  const organic = /\b(?:paper|cardboard|paperboard|corrugated|wood|cotton)\b/i.test(words);
  const mineral = /\b(?:glass|metal|steel|aluminum|aluminium|foil|ceramic)\b/i.test(words);
  if (/\b(?:compostable|biodegradable|bioplastics?|pla)\b/.test(words.replace(/\bnon[- ](?:compostable|biodegradable)\b/g, ''))) return {
    group: 'unknown', label: 'Check breakdown conditions', detail: 'Use a verified certification and the conditions it specifies.',
    reference: COMPOSTABLE_PLASTICS,
  };
  if ((plastic || mineral) && organic || /\b(?:blend|laminate[ds]?|composite|lined|coated)\b/.test(words)) return {
    group: plastic || mineral || /\b(?:board blend|foil blend)\b/.test(words) ? 'persistent' : 'unknown',
    label: 'Mixed or coated material', detail: 'Layers can behave differently. Check the full construction before treating it as biodegradable.',
    reference: MATERIALS_AT_SEA,
  };
  if (plastic || mineral) return {
    group: 'persistent', label: 'Non-biodegradable',
    detail: plastic ? 'Conventional plastic can fragment and leave smaller particles behind.' : 'This material can weather or corrode over time.',
    reference: MATERIALS_AT_SEA,
  };
  if (organic) return {
    group: 'biodegradable', label: 'Can biodegrade under suitable conditions', detail: 'Coatings, contamination and the disposal environment affect breakdown.',
    reference: COMPOST,
  };
  return { group: 'unknown', label: 'Material fate unverified', detail: 'A material specification is needed.' };
}

export function materialFateRows(product) {
  const rows = [];
  const isFood = Boolean(product.lifecycle?.production) ||
    (/^https?:\/\/(?:[^./]+\.)*openfoodfacts\.org\//i.test(product.source || '') &&
      Boolean(product.ingredients && product.ingredients !== 'Unknown'));
  const parts = product.originFallback?.construction || [];
  if (isFood) rows.push({
    kind: 'Contents', part: 'Food or drink', group: 'biodegradable', label: '100% consumed (assumed)',
    detail: 'The disposal estimate counts the packaging. Making and shipping the contents still count.',
  });
  const construction = parts.filter(item => item.kind === 'productMaterial');
  for (const item of construction) {
    rows.push({ kind: 'Product', part: item.component, material: item.value, source: item.url, modeled: item.scope === 'product_family', ...classifyFate(item.value) });
  }
  for (const item of parts.filter(entry => entry.kind === 'productComponent' &&
      !construction.some(part => part.component.toLowerCase() === entry.component.toLowerCase()))) {
    const electrical = /\b(?:blower|motor|electronic|battery|leds?|lighting|wiring|circuit)\b/i.test(item.component + ' ' + item.value);
    rows.push({ kind: 'Product', part: item.component, material: item.value, source: item.url,
      ...(electrical ? { group: 'persistent', label: 'Electrical part',
        detail: 'Contains non-biodegradable parts. Check local electronics collection options.' } : classifyFate()) });
  }
  if (!rows.length) rows.push({ kind: 'Product', part: 'Item', ...classifyFate() });

  const role = part => {
    const name = String(part.component || part.shape || '').toLowerCase();
    if (/lid|cap|closure/.test(name)) return 'lid';
    if (/seal/.test(name)) return 'seal';
    if (/label/.test(name)) return 'label';
    if (/base|bottom/.test(name)) return 'base';
    return 'body';
  };
  const modeled = new Map((product.lifecycle?.parts || []).map(part => [part.role, part]));
  const modeledMaterial = name => ({ boardBlend: 'Paperboard blend', foilBlend: 'Foil and plastic blend', film: 'Flexible plastic film' })[name] || name;
  const components = product.packaging?.components || [];
  for (const part of components) {
    const proxy = modeled.get(role(part));
    modeled.delete(role(part));
    const documented = part.material && !/^unknown\b/i.test(part.material);
    const material = documented ? part.material : part.modeledMaterial || modeledMaterial(proxy?.material);
    rows.push({ kind: 'Packaging', part: part.component || part.shape, material, source: documented ? part.sourceUrl : part.evidence?.modeledMaterial?.url || proxy?.sources?.[0],
      modeled: Boolean(material && (!documented || ['Similar package', 'Product-line estimate'].includes(part.evidenceStatus))), ...classifyFate(material) });
  }
  for (const part of modeled.values()) {
    const material = modeledMaterial(part.material);
    rows.push({ kind: 'Packaging', part: part.role, material, source: part.sources?.[0], modeled: true, ...classifyFate(material) });
  }
  if (!components.length && !modeled.size) {
    const hint = product.packaging?.hint;
    rows.push({ kind: 'Packaging', part: hint?.component || 'Retail packaging', material: hint?.material, source: hint?.sourceUrl,
      modeled: Boolean(hint), ...classifyFate(hint?.material) });
  }
  return rows;
}
