const EPA = 'https://www.epa.gov/system/files/documents/2025-01/ghg-emission-factors-hub-2025.pdf';
const CAN_STUDY = 'https://www.aluminum.org/sites/default/files/2021-10/2021AluminumCanLCAReportFullVersion.pdf';
const ALUMINUM_PRICE = 'https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-aluminum.pdf';
const SCRAP_PRICE = 'https://www2.calrecycle.ca.gov/Docs/Web/137689';
const PLASTIC_PERSISTENCE_SOURCE = 'https://marinedebris.noaa.gov/discover-marine-debris/mystery-how-long-until-it-s-gone';
const GLASS_PERSISTENCE_SOURCE = 'https://marinedebris.noaa.gov/monitoring-photo-gallery/glass/glass-fragments';
const CONFECTIONERY_FILM = 'https://www.jindalfilms.com/product-detail/?jpid=1023&jpsomid=1';
const TISSUE_CUBE = 'https://www.promotissue.eu/products/facial-tissues-with-logo/tissue-box-cube';
const FOLDING_BOXBOARD = 'https://www.metsagroup.com/contentassets/84b88cf26a0d4050b2d797215e2e64ec/metsaboard-classic-fbb-en-us.pdf';
const OAHU_SORTING = 'https://www.honolulu.gov/env/ref/blue-green-gray-sorting/';

export function oahuWrapperSorting(packaging) {
  const wrapper = packaging?.components?.find(part => /^(?:body|wrapper|outer wrapper)$/i.test(part.component || ''));
  if (packaging?.hint?.shape !== 'Flexible packet' && !wrapper?.candyWrapperComparison) return null;
  const exactMaterial = wrapper?.evidence?.material?.scope === 'exact_item' ? wrapper.material : '';
  const plastic = /\b(?:plastic|pet|hdpe|ldpe|pp|polyethylene|polypropylene)\b/i;
  if (!plastic.test(exactMaterial || packaging.hint?.material || wrapper?.modeledMaterial || wrapper?.material || '')) return null;
  return {
    path: exactMaterial ? 'Put the flexible plastic wrapper in Oʻahu’s gray trash cart. The blue cart accepts rigid plastic containers marked #1 or #2.'
      : 'If this is a flexible plastic wrapper, use Oʻahu’s gray trash cart. The blue cart accepts rigid plastic containers marked #1 or #2.',
    source: OAHU_SORTING,
  };
}

export function oahuContainerSorting(part) {
  const form = [part?.shape, part?.component].filter(Boolean).join(' ');
  const material = materialKey(part?.material) || materialKey(part?.modeledMaterial);
  const decision = (cart, path) => ({ cart, path, source: OAHU_SORTING });
  const closure = /\b(?:lid|cap|closure)\b/i.test(form) ||
    (/\bcapsule\b/i.test(form) && /\b(?:metal|steel|alumini?um)\b/i.test(part?.material || ''));
  if (closure) return decision('gray', 'Remove the lid or cap and place it in the gray cart.');
  if (/\b(?:label|seal|tab|base)\b/i.test(part?.component || '')) return null;
  if ((/^paper$/i.test(part?.material) && /\bbag\b/i.test(form)) || /\b(?:newspaper|office paper|paper bag)\b/i.test(form + ' ' + (part?.material || ''))) return decision('blue', 'Place clean, dry newspaper, office paper or paper bags loose in the blue cart.');
  if (/\balumin(?:um|ium)\b/i.test(material) && /\bbottle\b/i.test(form)) return decision('unknown', 'Check the bottle for a HI-5 deposit mark. Return marked beverage bottles to a redemption center.');
  if (material === 'corrugated' && /\bbox\b/i.test(form)) return decision('blue', 'Flatten the corrugated box and place it loose in the blue cart.');
  if (material === 'boxboard' || /\b(?:wrapper|bag)\b/i.test(form) && (material === 'pp' || material === 'ldpe' || /plastic|film/i.test(part?.material || ''))) return decision('gray', 'Place this packaging in the gray cart.');
  if (/\bcans?\b/i.test(form) && !/\b(?:label|lid|tab|aerosol|paint|fuel)\b/i.test(form) &&
      ['aluminum', 'steel'].includes(material)) {
    const prefix = materialKey(part.material) ? 'Empty and rinse the can' : 'If this is a metal food or drink can, empty and rinse it';
    return { cart: 'blue', path: prefix + ', then place it loose in Oʻahu’s blue recycling cart.', source: OAHU_SORTING };
  }
  return oahuBottleSorting(part);
}

export function oahuBottleSorting(part) {
  const form = [part?.shape, part?.component].filter(Boolean).join(' ');
  if (!/\b(bottle|jug|jar)\b/i.test(form) || /\b(?:cap|lid|label|seal)\b/i.test(part.component || '')) return null;
  const key = materialKey(part.material) || materialKey(part.modeledMaterial);
  if (key === 'glass') return {
    cart: 'blue',
    path: materialKey(part.material) === 'glass' ? 'Rinse the glass bottle or jar, remove and discard the lid, and put the container loose in the blue cart.'
      : 'If this bottle or jar is glass, rinse it, discard the lid, and put the container loose in the blue cart.',
    source: OAHU_SORTING,
  };
  if (!/\b(bottle|jug)\b/i.test(form)) return null;
  if (['pet', 'hdpe'].includes(key) || !key && /\bplastic\b/i.test(part.material || '')) return {
    cart: key ? 'blue' : 'unknown',
    path: 'Blue cart for rigid plastic marked #1 or #2. Rinse and remove the cap.',
    source: OAHU_SORTING,
  };
  if (['ldpe', 'pp'].includes(key)) return {
    cart: 'gray',
    path: 'Oʻahu’s blue cart accepts rigid plastic marked #1 or #2. This plastic type goes in the gray cart.',
    source: OAHU_SORTING,
  };
  return null;
}

export function packagingPersistence(product, pathway) {
  const parts = product.packaging?.components || [];
  const glass = parts.find(part => /\b(bottle|jar)\b/i.test(part.shape || '') &&
    (materialKey(part.material) || materialKey(part.modeledMaterial)) === 'glass');
  if (glass) {
    const subject = materialKey(glass.material) === 'glass' ? 'The glass container' : 'If the container is glass, it';
    if (pathway === 'H-POWER waste-to-energy') return {
      headline: 'Glass does not burn as fuel',
      detail: 'The treatment estimate uses the glass factor for this container.',
    };
    return {
      headline: 'Glass can leave sharp fragments',
      ...(pathway === 'Litter (conditional)' && { stages: 'Whole bottle → sharp fragments → weathered glass' }),
      detail: `${subject} can break and leave sharp pieces. Over time, water and abrasion can smooth their edges. The timeline depends on conditions.`,
      source: GLASS_PERSISTENCE_SOURCE,
    };
  }
  const aluminumCan = parts.find(part => /\bcan\b/i.test([part.component, part.shape].join(' ')) &&
    (materialKey(part.material) || materialKey(part.modeledMaterial)) === 'aluminum');
  if (aluminumCan) return {
    headline: 'An aluminum can can persist as metal litter',
    detail: 'If littered, the can can corrode or break into sharp pieces. Its breakdown time depends on local conditions.',
  };
  const isPlastic = value => /\b(?:plastic|pet|hdpe|ldpe|pp|polyethylene|polypropylene)\b/i.test(value || '');
  const observed = product.packaging?.components?.some(part => isPlastic(part.material));
  const assumed = isPlastic(product.packaging?.hint?.material) ||
    product.packaging?.components?.some(part => isPlastic(part.modeledMaterial)) ||
    product.lifecycle?.parts?.some(part => /^(film|pet|hdpe|ldpe|pp|foilBlend|boardBlend)$/.test(part.material));
  if (!observed && !assumed) return null;
  const subject = observed ? 'Plastic packaging' : 'If the packaging is plastic, it';
  if (pathway === 'H-POWER waste-to-energy') {
    return { headline: 'The packaging is burned in this scenario', detail: 'The climate estimate covers waste-to-energy treatment.' };
  }
  if (pathway === 'Litter (conditional)') {
    return {
      headline: 'Plastic can outlast the visible packaging',
      stages: 'Whole package → visible fragments → microplastics under 5 mm',
      detail: `${subject} can become brittle in sunlight and break apart in waves. The tiny pieces are still plastic. The time for each stage depends on the material, thickness and where it ends up. The lifetime of this packaging is unverified.`,
      source: PLASTIC_PERSISTENCE_SOURCE,
    };
  }
  if (pathway === 'Landfill') {
    return {
      headline: 'Breakdown time in landfill is unverified',
      detail: `${subject} can persist in landfill. Buried packaging is exposed to different conditions than packaging at sea.`,
      source: PLASTIC_PERSISTENCE_SOURCE,
    };
  }
  return {
    headline: 'Plastic litter can become microplastics',
    detail: 'Choose Ocean litter to see what happens when plastic breaks into smaller pieces.',
    source: PLASTIC_PERSISTENCE_SOURCE,
  };
}

// EPA 2025 Table 9, converted to kg CO₂e per short ton.
export const wasteFactors = {
  // EPA Table 9, Mixed Paper (general), used as a folding-boxboard proxy.
  boxboard: { gray: 50, landfill: 890 },
  pet: { recycling: 230, landfill: 20, gray: 2050 },
  hdpe: { recycling: 210, landfill: 20, gray: 2800 },
  ldpe: { landfill: 20, gray: 2800 },
  pp: { recycling: 200, landfill: 20, gray: 2800 },
  glass: { recycling: 50, landfill: 20, gray: 10 },
  aluminumCan: { recycling: 60, landfill: 20, gray: 10 },
  steelCan: { recycling: 320, landfill: 20, gray: 10 },
  corrugated: { recycling: 110, landfill: 1000, gray: 50 },
};

export function estimateBoosterWrapper(hint, components) {
  if (!hint || !/plastic/i.test(hint.material)) return null;
  const wrapper = components.find(part => /^(?:body|wrapper|outer wrapper)$/i.test(part.component || ''));
  const reportedMaterial = materialKey(wrapper?.material) || materialKey(wrapper?.modeledMaterial);
  if (reportedMaterial && reportedMaterial !== 'pp' || reportedMaterial === 'pp' && wrapper.weightG > 0) return null;
  // Sleeve interiors approximate the folded pack. Allow 10% at the high end for overlap.
  // Treat the 80 μm comparator as PP at the same 0.91 g/cm³ as the 20 μm film.
  const weight = wrapper?.weightG > 0 ? { low: wrapper.weightG, high: wrapper.weightG } : {
    low: 2 * 0.068 * 0.118 * 18.2,
    high: 2 * 0.073 * 0.125 * 1.10 * (80 * 0.91),
  };
  const emissions = Object.fromEntries(['gray', 'landfill'].map(path => [path, {
    low: weight.low * wasteFactors.pp[path] / 907.18474,
    high: weight.high * wasteFactors.pp[path] / 907.18474,
  }]));
  return { weight, estimatedWeight: !(wrapper?.weightG > 0), emissions,
    basis: 'Assumes polypropylene (PP) film. Comparable sleeve dimensions of 68 × 118 to 73 × 125 mm, two faces, 20–80 μm film and up to 10% extra area for overlap. The exact wrapper construction is unverified.',
    sources: {
      'Comparable sleeve, small': 'https://pristinedisplay.com/en/products/tcg-booster-pack-acrylic',
      'Comparable sleeve, large': 'https://phoenix-shield.com/wp-content/uploads/2026/09/product-catalog-EN.pdf',
      'Supplier film weight': 'https://www.jindalfilms.com/wp-content/uploads/jindal-products/productinfo/fmnm/Metallyte%20Films%20at%20a%20glance.pdf',
      'Booster packaging specifications': 'https://carddeckpress.com/components/boosters/',
      'EPA waste factors': EPA,
    },
  };
}

// California 2026 beverage-container processing notice, scrap USD per short ton.
const bottleScrap = { pet: 273.02, hdpe: 296.54, glass: 6.20 };

const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const massUnits = { g: 1, kg: 1000, mg: 0.001, oz: 28.349523125, lb: 453.59237 };

export function grams(value, unit) {
  const match = String(value ?? '').trim().match(/^(\d+(?:\.\d+)?|\.\d+)\s*([a-z]+)?$/i);
  if (!match) return null;
  const inline = match[2]?.toLowerCase();
  const declared = String(unit || '').trim().toLowerCase();
  if (inline && declared && inline !== declared) return null;
  const result = Number(match[1]) * massUnits[inline || declared];
  return positive(result) ? result : null;
}

export function primaryMassQuantity(size) {
  const text = String(size ?? '').trim();
  const pair = /^([^()]+)\(\s*([^()]+)\s*\)$/.exec(text);
  if (!pair) return text;
  const first = pair[1].trim().replace(',', '.');
  const second = pair[2].trim().replace(',', '.');
  const primary = grams(first);
  const alternate = grams(second);
  return primary && alternate && Math.abs(primary - alternate) / primary <= 0.05 ? first : text;
}

export function materialKey(material = '') {
  const name = String(material).toLowerCase().replace(/[_-]/g, ' ');
  if (/\b(composite|mixed|lined|laminat\w*|multilayer)\b|[+/]|\band\b/.test(name)) return '';
  if (/\b(pet|pete|polyethylene terephthalate)\b/.test(name)) return 'pet';
  if (/\b(hdpe|high density polyethylene)\b/.test(name)) return 'hdpe';
  if (/\b(ldpe|low density polyethylene)\b/.test(name)) return 'ldpe';
  if (/\b(pp|polypropylene)\b/.test(name)) return 'pp';
  if (/\bglass\b/.test(name)) return 'glass';
  if (/\b(aluminum|aluminium)\b/.test(name)) return 'aluminum';
  if (/\bsteel\b/.test(name)) return 'steel';
  if (/\bcorrugated\b/.test(name)) return 'corrugated';
  if (/\b(?:paperboard|boxboard)\b/.test(name)) return 'boxboard';
  return '';
}

export function volumeMl(size) {
  const match = String(size ?? '').trim().match(/^(\d+(?:\.\d+)?)\s*(ml|l|fl\.?\s*oz\.?)\b/i);
  if (!match) return null;
  const unit = match[2].toLowerCase();
  return Number(match[1]) * (unit === 'ml' ? 1 : unit === 'l' ? 1000 : 29.5735295625);
}

function comparableMass(key, form, size, product) {
  const ml = volumeMl(size);
  if (key === 'glass' && form === 'jar') {
    const name = product?.productName || '';
    const netMass = grams(primaryMassQuantity(size));
    if (netMass >= 450 && netMass <= 550 && /\b(?:jam|jelly|marmalade|preserves|fruit spread)\b/i.test(name) &&
        !/\b(?:multipack|packs?|case of)\b/i.test(name)) {
      return { low: 225, high: 270, modeled: true,
        basis: 'Empty glass body range from supplier specifications for jars intended for 450–500 g of jam. Lid and label excluded.',
        sources: ['https://www.ghaniglass.com/food-beverages/'] };
    }
  }
  if (key === 'pet' && form === 'bottle' && ml > 0) {
    const description = [product?.productName, ...(product?.categories || []),
      /^(?:mineral |spring |artesian |purified |carbonated )?water\.?$/i.test(product?.ingredients || '') ? product.ingredients : ''].join(' ');
    const drink = /\b(water|cola|soda|juice|beverages?|soft drinks?)\b/i.test(description);
    const water = /\bwater\b/i.test(description) && !/carbonated|sparkling|cola|soda|juice/i.test(description);
    const beverageStudy = 'https://bottledwater.org/wp-content/uploads/2024/04/IBWA-Trayak-Full-Report-32321.pdf#page=11';
    const options = [
      { ml: 500, applies: drink, low: water ? 8.3 : 19.7, high: water ? 19.7 : 28,
        basis: water ? 'Still-water study and beverage supplier body weights' : 'Beverage supplier body weights',
        sources: [...(water ? [beverageStudy] : []), 'https://product-catalogue.alpla.com/product/500-ml-beverage-bottle-long-neck',
          ...(!water ? ['https://product-catalogue.alpla.com/product/500-ml-beverage-bottle-38-mm-3-start-0'] : [])] },
      { ml: 2000, applies: drink || !product, low: 42.5, high: 43.2, basis: 'Comparable beverage bottle bodies',
        sources: ['https://www.envases.mx/en/products/beverage/bullet-bottle-18g/', 'https://www.patrico.co.uk/app/uploads/2025/12/2L-Clear-Round-PET-Bottle-28mm-Neck_PET02.00LTRCLROPB.pdf'] },
      { ml: 500, applies: !drink, low: 32, high: 38.5, basis: 'General-purpose PET bottle bodies',
        sources: ['https://www.greiner-gpi.com/en/Bottle_pf_372748', 'https://www.chemcogroup.com/packaging/personal-care-and-cosmetics/500ml-standard-bottle-3/'] },
    ];
    const nearest = options.filter(option => option.applies && Math.abs(option.ml - ml) / ml <= 0.25)
      .sort((a, b) => Math.abs(a.ml - ml) - Math.abs(b.ml - ml))[0];
    if (nearest) return { low: nearest.low, high: nearest.high, modeled: true, sources: nearest.sources,
      basis: `${nearest.basis} at ${nearest.ml} mL used for this ${ml} mL scenario. Cap and label excluded.` };
  }
  if (key === 'glass' && form === 'bottle' && ml === 500 && /\b(?:vinegar|olive oil)\b/i.test(product?.productName || '')) {
    return { low: 340, high: 385, modeled: true,
      basis: 'Two comparable 500 mL oil and vinegar bottle bodies, Dorica and Marasca. Cap and label excluded.',
      sources: ['https://b2bmap.com/brochure/2026/kandil-glass-glass-containers-is-catalogue-2025-1769942678.pdf#page=18'] };
  }
  if (key === 'glass' && form === 'bottle' && ml === 750 && /\bwine\b/i.test(product?.productName || '') &&
      !/\b(?:vinegar|sparkling|fortified|cooking)\b/i.test(product.productName)) {
    return { low: 395, high: 500, modeled: true,
      basis: 'Two comparable 750 mL still-wine glass bottles. Body only, excluding closure and label.',
      sources: ['https://www.vidrala.com/default/documentos/sheets/122-Wines-bg_nova_natura_75_cl_bvs_4-Blanco-en-M_02.pdf',
        'https://www.vidrala.com/default/documentos/sheets/8556-Wines-bd_tradition_natura_75_cl-Blanco-en-M_02.pdf'] };
  }
  const spirits = /\b(?:liqueurs?|spirits|vodka|whisk(?:e)?y|gin|rum|tequila|brandy)\b/i
    .test([product?.productName, product?.capacityEstimate?.productLine, ...(product?.categories || [])].join(' '));
  if (key === 'glass' && form === 'bottle' && spirits && ml >= 690 && ml <= 710) {
    return { low: 450, high: 618, modeled: true,
      basis: 'Empty glass body range from two comparable 700 mL spirits bottles. Cap and label excluded.',
      sources: ['https://www.vidrala.com/en/catalogue/other-markets/spirits/sherry-70-cl/',
        'https://www.stoelzle.com/wp-content/uploads/2021/04/catalogue-spirits-standard-EN.pdf?nocache=1&t=1745858870'] };
  }
  if (key === 'aluminum' && form === 'can' && ml >= 350 && ml <= 415) {
    return { low: 12.99, high: 12.99, modeled: true,
      basis: 'North American beverage-can study average metallic mass (13.6 fl oz average can).',
      sources: [CAN_STUDY] };
  }
  return null;
}

const display = (range, precision) => {
  const low = range.low.toFixed(precision);
  const high = range.high.toFixed(precision);
  return low === high ? low : `${low}–${high}`;
};

export function withCandyWrapperComparison(product, components) {
  const name = product.productName || '';
  const netMass = grams(product.size);
  if (!(netMass >= 25 && netMass <= 70) || !/\b(?:candy|chocolate|confectionery)\s+bar\b/i.test(name) ||
      /\b(?:packs?|case of|ice cream|toy)\b/i.test(name)) return components;
  const [existing] = components;
  const wrapper = existing || { component: 'Wrapper', shape: 'Wrapper', material: 'Unknown' };
  if (components.length > 1 || !/wrap|film|flexible/i.test(`${wrapper.shape} ${wrapper.component}`)) return components;
  const material = materialKey(wrapper.material) || materialKey(wrapper.modeledMaterial);
  const genericPlastic = /^(?:unknown|plastic|flexible plastic)(?:\s*\(resin unverified\))?$/i.test(wrapper.material || 'Unknown');
  if (material ? material !== 'pp' : !genericPlastic) return components;
  return [{ ...wrapper, candyWrapperComparison: true,
    modeledMaterial: wrapper.modeledMaterial || 'Polypropylene film',
    evidenceStatus: wrapper.evidenceStatus || 'Comparison scenario',
  }];
}

function tissueCartonComparison(component, size, product) {
  const name = product?.productName || '';
  const style = [product?.packaging?.style, component.shape, name].filter(Boolean).join(' ');
  const material = component.material || 'Unknown';
  if (!/\b(?:facial tissues?|tissue boxes?)\b/i.test(name) ||
      !/\b(?:upright|cube)\b/i.test(style) || !/\bbox(?:es)?\b/i.test(component.shape || '') ||
      !/^(?:unknown|paper|cardboard|paperboard|folding boxboard)$/i.test(material)) return null;
  const countMatch = [...[size, name].join(' ').matchAll(/\b(\d{1,2})\s*(?:[–-]\s*)?(?:boxes|pack)\b|\bpack of (\d{1,2})\b/gi)]
    .map(match => Number(match[1] || match[2]));
  const counts = [...new Set(countMatch)];
  if (counts.length !== 1 || counts[0] < 1) return null;
  const count = counts[0];
  // A comparable upright box has 110 × 110 × 120 mm sides. Use its six-face
  // area as an approximation, excluding dispenser film and outer wrap.
  const length = 0.11;
  const width = 0.11;
  const height = 0.12;
  const area = 2 * (length * width + length * height + width * height);
  const sources = [TISSUE_CUBE, FOLDING_BOXBOARD, component.evidence?.shape?.url || component.sourceUrl].filter(Boolean);
  return {
    material: 'Folding paperboard',
    low: count * area * 200, high: count * area * 340, modeled: true,
    basis: `Board for ${count} upright tissue boxes. Comparable 110 × 110 × 120 mm carton surface area × 200–340 g/m² folding boxboard × ${count}. Excludes tissues, dispensing film and outer wrap.`,
    sources,
  };
}

function batteryCardComparison(component, size, product) {
  const title = product?.productName || '';
  if (!/\bAA\b/i.test(title) || !/\bbatter(?:y|ies)\b/i.test(title) ||
      !/^8 AA batteries$/i.test(size) && !/\b8[ -](?:piece|pack|count)\b/i.test(title) ||
      !/^(?:retail card|blister card|card backing)$/i.test(component.shape || '') ||
      !/^(?:unknown|paperboard|folding paperboard)$/i.test(component.material || 'Unknown')) return null;
  const area = 0.119 * 0.174;
  return { material: 'Folding paperboard', low: area * 200, high: area * 340, modeled: true,
    basis: 'Backing only. Assumes one paperboard sheet with the footprint of a comparable eight-AA card (119 × 174 mm), at 200–340 g/m². Other packaging is excluded.',
    sources: ['https://volga-video.ru/sites/default/files/presentations/duracell_03-09.pdf#page=15', FOLDING_BOXBOARD] };
}

export function reconcileSourcedWeights(readings) {
  const rank = ({ scope }) => ({
    exact_item: 3, package_label: 3, exact_model: 2, catalog: 2, similar_package: 1, similar_component: 1,
  })[scope] ?? 2;
  const valid = readings.filter(item => positive(item.grams) && !(item.sizeDifference > 0.25));
  if (!valid.length) return null;
  const strongest = Math.max(...valid.map(rank));
  let selected = valid.filter(item => rank(item) === strongest);
  if (strongest === 1 && selected.some(item => Number.isFinite(item.sizeDifference))) {
    const closest = Math.min(...selected.map(item => item.sizeDifference ?? Infinity));
    selected = selected.filter(item => item.sizeDifference === closest);
  }
  const low = Math.min(...selected.map(item => item.grams));
  const high = Math.max(...selected.map(item => item.grams));
  return {
    low, high, modeled: strongest === 1 || low !== high,
    basis: low !== high
      ? strongest === 1 ? 'Range of cited comparable weights.' : 'Sources give different weights for the same part. The estimate spans those values.'
      : selected[0].basis || (strongest === 1 ? 'Cited comparable weight' : 'Reported component weight'),
    sources: [...new Set(selected.map(item => item.url).filter(Boolean))],
    readings: selected,
  };
}

export function estimatePackaging(component, size, product) {
  const documentedKey = materialKey(component.material);
  const inferred = tissueCartonComparison(component, size, product) || batteryCardComparison(component, size, product);
  const modeledMaterial = component.modeledMaterial || (!component.userMaterial && !documentedKey && inferred?.material) || undefined;
  const modeledKey = !documentedKey && materialKey(modeledMaterial);
  const key = documentedKey || modeledKey || '';
  const shape = String(component.shape || '').toLowerCase();
  const form = /\bbottle\b/.test(shape) ? 'bottle' : /\b(beverage can|drink can|can)\b/.test(shape) ? 'can' : /\bjar\b/.test(shape) ? 'jar' : '';
  const part = String(component.component || '').toLowerCase();
  const canEligible = form === 'can' && /^(|can|beverage can|drink can|container)$/.test(part);
  const bodyEligible = /^(|(?:retail )?bottle|body|container)$/.test(part);
  const jarEligible = form === 'jar' && /^(|jar|glass jar|body|container)$/.test(part);
  const source = component.evidence?.weightG?.url || component.sourceUrl;
  const modeledWeight = Boolean(component.weightIsEstimate || component.evidence?.weightG?.scope === 'similar_package');
  const readings = component.weightEvidence?.filter(reading => !reading.comparableMaterial || reading.comparableMaterial === key);
  const chosen = component.selectedWeight && readings?.find(reading =>
    reading.url === component.selectedWeight.url && reading.comparableSize === component.selectedWeight.comparableSize &&
    (reading.grams === component.selectedWeight.grams ||
      reading.retailPackCount > 1 && reading.grams * reading.retailPackCount === component.selectedWeight.grams));
  const citedMass = chosen ? reconcileSourcedWeights([{ ...chosen, sizeDifference: undefined,
    basis: `User-selected lower-confidence weight from ${chosen.comparableSize || 'a differently sized package'}.`,
  }]) : readings?.length ? reconcileSourcedWeights(readings) : null;
  const mass = citedMass || (positive(component.weightG) ? {
    low: component.weightG, high: component.weightG,
    modeled: modeledWeight,
    basis: component.weightBasis || (modeledWeight ? 'Cited comparable empty package weight' : 'Reported empty component mass'),
    sources: source ? [source] : [],
  } : component.candyWrapperComparison ? {
    low: 0.016 * 18.2, high: 0.032 * 27.3, modeled: true,
    basis: 'Assumes 160–320 cm² of unfolded wrapper and uses 18.2–27.3 g/m² from a supplier’s polypropylene confectionery film. The area is a scenario input.',
    sources: [CONFECTIONERY_FILM],
  } : key === 'boxboard' && inferred ? inferred
    : ((form === 'bottle' && bodyEligible) || canEligible || jarEligible ? comparableMass(key, form, size, product) : null));
  const factorKey = key === 'aluminum' || key === 'steel' ? (canEligible ? key + 'Can' : '') : key;
  const factors = wasteFactors[factorKey];
  const waste = {};
  if (mass && factors) {
    const sorting = oahuContainerSorting({ ...component, modeledMaterial });
    for (const path of ['gray', 'landfill', 'recycling']) {
      if (path === 'recycling' && !['blue', 'gray'].includes(sorting?.cart)) continue;
      const factor = factors[path === 'recycling' && sorting.cart === 'gray' ? 'gray' : path];
      if (factor === undefined) continue;
      if (component.candyWrapperComparison && path === 'recycling') continue;
      waste[path] = { low: mass.low * factor / 907.18474, high: mass.high * factor / 907.18474 };
    }
  }
  const price = key === 'aluminum' && mass ? {
    low: mass.low * 1.80 / 453.59237, high: mass.high * 1.80 / 453.59237,
    source: ALUMINUM_PRICE, basis: '2025 U.S. spot aluminum ingot benchmark; USD 1.80/lb.',
  } : null;
  const scrap = mass && form === 'bottle' && bodyEligible && bottleScrap[key] ? {
    low: mass.low * bottleScrap[key] / 907184.74,
    high: mass.high * bottleScrap[key] / 907184.74,
    source: SCRAP_PRICE, basis: 'California 2026 beverage-container scrap benchmark; excludes redemption value.',
  } : null;
  const wasteText = path => waste[path] ? `${display(waste[path], 1)} g CO₂e${mass.modeled || modeledKey ? ' (modeled)' : ''}` : 'Unknown';
  return {
    ...component, modeledMaterial, materialKey: key, massEstimate: mass, waste,
    materialAssumption: modeledKey ? `${modeledMaterial} modeled from ${component.evidence?.modeledMaterial?.scope === 'product_family' ? 'a product-line source' : 'a comparable package'}.` : null,
    wasteSource: Object.keys(waste).length ? EPA : null,
    wasteBasis: key === 'boxboard' ? 'Uses the EPA mixed-paper treatment factor as a proxy for folding paperboard.' : null,
    weightText: mass ? `${display(mass, 2)} g${mass.modeled ? ' (modeled)' : ''}` : 'Unknown (weight unverified)',
    recyclingCO2: wasteText('recycling'), grayCO2: wasteText('gray'), landfillCO2: wasteText('landfill'),
    materialValue: price ? { ...price, value: '$' + display(price, 3), estimate: true } : null,
    scrapValue: scrap ? { ...scrap, value: '$' + display(scrap, 4) + ' · CA scrap benchmark', estimate: true } : null,
    productionEstimate: key === 'aluminum' && canEligible && volumeMl(size) >= 350 && volumeMl(size) <= 415
      ? { grams: 77.1, source: CAN_STUDY, basis: 'North American industry-average cradle-to-gate emissions per empty beverage can.' }
      : null,
  };
}

export function packagingImpacts(components) {
  const disposal = {};
  let partial = false;
  for (const path of ['recycling', 'gray', 'landfill']) {
    const included = components.filter(c => c.waste?.[path]);
    const excluded = components.length - included.length;
    disposal[path] = 'Unknown';
    if (included.length) {
      const total = included.reduce((sum, c) => ({
        low: sum.low + c.waste[path].low, high: sum.high + c.waste[path].high,
      }), { low: 0, high: 0 });
      const modeled = included.some(c => c.massEstimate.modeled || c.materialAssumption);
      disposal[path] = `${display(total, 1)} g CO₂e${modeled ? ' (modeled)' : ''}${excluded ? ' · subtotal' : ''}`;
      partial ||= excluded > 0;
    }
  }
  const priced = components.filter(c => c.materialValue);
  const total = priced.reduce((sum, c) => ({
    low: sum.low + c.materialValue.low, high: sum.high + c.materialValue.high,
  }), { low: 0, high: 0 });
  const productionEstimates = components.flatMap(c => c.productionEstimate ? [c.productionEstimate] : []);
  return {
    production: productionEstimates.length ? `${productionEstimates.reduce((sum, p) => sum + p.grams, 0).toFixed(1)} g CO₂e · packaging only (industry average)` : 'Unknown (no matching production factor)',
    productionEstimates,
    freight: 'Unknown (route modes and distances needed)',
    disposal: { ...disposal, partial, source: EPA },
    lifecycle: 'Incomplete (no verified full lifecycle total)',
    materialValue: priced.length ? '$' + display(total, 3) + (priced.length < components.length ? ' · benchmark subtotal' : ' · commodity benchmark') : 'Unknown',
    scrapValue: components.filter(c => c.scrapValue).length === 1
      ? components.find(c => c.scrapValue).scrapValue.value
      : 'Unknown',
  };
}
