import { oahuContainerSorting, estimatePackaging, grams, materialKey, primaryMassQuantity, volumeMl, wasteFactors } from './packaging-impact.mjs';

import worldCountries from './world-countries.json' with { type: 'json' };

const EPA = 'https://www.epa.gov/system/files/documents/2025-01/ghg-emission-factors-hub-2025.pdf';
const FREIGHT = 'https://measuringemissionsguide.environment.govt.nz/8_freight.html';
const WARM = 'https://www.epa.gov/system/files/documents/2023-12/warm_containers_packaging_and_non-durable_goods_materials_v16_dec.pdf';
const SOFT_DRINK = 'https://research.manchester.ac.uk/en/publications/life-cycle-environmental-impacts-of-carbonated-soft-drinks/';
const TUBE_MASS = 'https://onlinelibrary.wiley.com/doi/abs/10.1002/cite.202300110';
const TUBE_PARTS = 'https://www.americanchemistry.com/content/download/8067/file/A-Study-of-Packaging-Efficiency-as-it-Relates-to-Waste-Prevention.pdf';
const JAR_MASS = 'https://glass-pack.com/product-category/jars/multi-purpose/';
const CAP_MASS = 'https://www.preciplas.com/Closure.php';
const SHORT_TON_GRAMS = 907184.74;
const HONOLULU = { name: 'Honolulu', point: [-157.86, 21.31] };

const range = (low, high = low) => ({ low, high });
const multiply = (a, b) => range(a.low * b.low, a.high * b.high);
const sum = values => values.reduce((total, n) => range(total.low + n.low, total.high + n.high), range(0));

const crisps = {
  match: /\b(pringle\w*|potato[- ](?:chips|crisps)|tortilla[- ]chips|corn[- ]chips)\b/i,
  rate: range(1.75, 3.78),
  label: 'Crisps and chips proxy',
  basis: 'CONCITO potato crisps, Netherlands to Denmark. Agriculture, land use and other stages combined. Separately reported packaging, transport and retail are excluded. Tortilla and corn chips use the same broad snack proxy.',
  sources: ['https://www.thebigclimatedatabase.com/activity/Ra00364-NL/', 'https://www.thebigclimatedatabase.com/activity/Ra00364-DK/'],
};
const spread = {
  match: /\b(nutella|hazelnut[- ]spread|chocolate[- ](?:and[- ]hazelnut[- ])?spread)\b/i,
  rate: range(5.9, 9.11),
  label: 'Chocolate-hazelnut spread proxy',
  basis: 'ADEME reports 9.11 kg CO₂e/kg for the full proxy. This scenario allocates 65–100% to ingredients and processing because a climate-only stage split was unavailable. The allocation is a modeling assumption.',
  sources: ['https://agribalyse.ademe.fr/app/aliments/31032'],
};
const bread = {
  match: /\b(breads?|sandwich[- ]loaf|loaf[- ]bread)\b/i,
  rate: range(1.04, 1.50),
  label: 'Packaged bread proxy',
  basis: 'CONCITO industrial wheat bread, Denmark to Netherlands. Agriculture, indirect land use and other stages combined. Packaging, transport and retail are excluded.',
  sources: ['https://www.thebigclimatedatabase.com/activity/Ra00028-DK/', 'https://www.thebigclimatedatabase.com/activity/Ra00028-NL/'],
};
const water = {
  match: /\b(bottled[- ]waters?|mineral[- ]water|spring[- ]water|purified[- ]water|drinking[- ]water|sparkling[- ]water)\b/i,
  rate: range(0.013, 0.057),
  label: 'Bottled water proxy',
  basis: 'CONCITO drinking-water treatment (about 1 g/kg) plus comparable Amienyo et al. beverage filling energy (12–56 g/L). The model uses a density of 1 kg/L.',
  sources: ['https://www.thebigclimatedatabase.com/activity/Ra00068-GB/', SOFT_DRINK],
};
const soda = {
  match: /\b(cola|coca[- ]cola|pepsi|sprite|fanta|root[- ]beer|soft[- ]drinks?|ginger[- ]ale|carbonated[- ](?:drink|beverage)s?|diet[- ]soda|sodas?)\b/i,
  label: 'Carbonated soft drink proxy',
  sources: [SOFT_DRINK],
};

function productionFor(product, contents, beverage) {
  const name = `${product.productName || ''} ${product.brand || ''} ${(product.categories || []).join(' ')}`;
  const profiles = beverage ? [soda, water] : [spread, crisps, bread];
  const waterOnly = beverage && /^(?:(?:natural|still|artesian|purified|sparkling|spring|mineral)\s+)*water\.?$/i
    .test(String(product.ingredients || '').trim());
  const profile = profiles.find(({ match }) => match.test(name)) || (waterOnly ? water : null);
  if (!profile) return null;
  const sugarFree = /\b(zero|sugar[- ]free|diet|no[- ]sugar)\b/i.test(name);
  const rate = profile !== soda ? profile.rate : range(sugarFree ? 0.024 : 0.052, sugarFree ? 0.068 : 0.096);
  const basis = profile !== soda ? profile.basis :
    'Amienyo et al., Fig. 3. Ingredients plus filling energy across package formats.' + (sugarFree ? ' The sugar-free proxy adjusts for the sweetener and process uncertainty.' : ' Uses the regular soft-drink proxy.');
  return { ...multiply(contents, rate), label: profile.label, basis, sources: profile.sources };
}

function componentRole(component) {
  const text = String(component.component || component.shape || '').toLowerCase();
  if (/lid|cap|closure/.test(text)) return 'lid';
  if (/seal|foil/.test(text)) return 'seal';
  if (/label/.test(text)) return 'label';
  if (/base|bottom/.test(text)) return 'base';
  return 'body';
}

function packageForm(product, components, beverage) {
  const details = [product.productName, product.brand, ...(product.categories || []), product.packaging?.description,
    ...components.flatMap(c => [c.component, c.shape])].filter(Boolean).join(' ');
  if (/\b(tube|canister|pringles)\b/i.test(details)) return 'tube';
  if (/\bjar\b/i.test(details) || spread.match.test(details)) return 'jar';
  if (/\b(pouch|bags?|packet)\b/i.test(details)) return 'bag';
  if (/\b(bottle|jug)\b/i.test(details)) return 'bottle';
  if (/\bcan\b/i.test(details)) return 'can';
  if (/\b(box|carton)\b/i.test(details)) return 'box';
  if (beverage && soda.match.test(details)) return volumeMl(product.size) >= 450 ? 'bottle' : 'can';
  if (beverage && water.match.test(details)) return 'bottle';
  if (crisps.match.test(details) || bread.match.test(details)) return 'bag';
  return '';
}

function assumedComponents(form, size, contents, actual, product) {
  // Model a primary retail package; a case allocation is never treated as tare.
  const model = {
    bottle: [
      ['body', 'pet', range(8 + 12 * contents.low / 1000, 18 + 18 * contents.high / 1000), SOFT_DRINK, 'PET bottle body; broad size-scaled assumption'],
      ['lid', 'hdpe', range(2.15, 2.6), CAP_MASS, 'Comparable carbonated beverage closure'],
      ['label', 'pp', range(0.5, 2), null, 'Assumed thin plastic label'],
    ],
    can: [['body', 'aluminum', range(12.99), null, 'Beverage-can body and lid modeled together']],
    jar: [
      ['body', 'glass', range(contents.low * 0.38, contents.high * 0.60), JAR_MASS, 'Comparable glass jar; jar-to-content mass scaled from 370–410 mL jars'],
      ['lid', 'pp', range(5, 18), null, 'Assumed plastic screw lid'],
      ['seal', 'foilBlend', range(0.5, 2), null, 'Assumed foil and polymer seal'],
    ],
    tube: [
      ['body', 'boardBlend', range(16.5, 40.5), TUBE_MASS, 'Tube mass range divided among the body, base, lid and seal'],
      ['base', 'steel', range(5, 7), TUBE_PARTS, 'Assumed steel share of the measured paper-and-metal assembly'],
      ['lid', 'ldpe', range(1.5, 2.9), TUBE_PARTS, 'Comparable snack tube lid'],
      ['seal', 'foilBlend', range(0.6, 0.6), TUBE_PARTS, 'Comparable snack tube seal'],
    ],
    bag: [['body', 'film', range(contents.low * 0.01, contents.high * 0.09), TUBE_MASS, 'Broad flexible food-packaging mass assumption based on contents']],
    box: [['body', 'corrugated', range(contents.low * 0.04, contents.high * 0.18), WARM, 'Assumed carton mass using contents mass; corrugated serves as a board proxy']],
  }[form] || [];

  const planned = new Map(model.map(row => [row[0], row]));
  const glassBottle = form === 'bottle' && actual.some(part => componentRole(part) === 'body' &&
    (materialKey(part.material) || materialKey(part.modeledMaterial)) === 'glass');
  if (glassBottle) planned.clear();
  const parts = actual.map(component => {
    const role = componentRole(component);
    const fallback = planned.get(role);
    planned.delete(role);
    const shaped = role === 'body' && (!component.shape || /unknown|body/i.test(component.shape)) ? { ...component, shape: form } : component;
    const inferred = { ...shaped, modeledMaterial: shaped.modeledMaterial || (fallback?.[1] === 'pet' ? 'PET' : undefined) };
    const estimated = estimatePackaging(inferred, size, product);
    const known = estimated.materialKey || materialKey(component.material);
    const mass = estimated.massEstimate || (fallback && known === fallback[1] ? fallback[2] : null) || (
      fallback && !known ? fallback[2] : null
    ) || (fallback && form !== 'bottle' ? range(fallback[2].low * 0.6, fallback[2].high * 2) : null);
    return {
      role, shape: shaped.shape, component: shaped.component, material: known || fallback?.[1], mass, production: estimated.productionEstimate,
      assumed: !materialKey(component.material) || !component.weightG || estimated.massEstimate?.modeled ||
        ['product_family', 'similar_package'].includes(component.evidence?.material?.scope),
      basis: [estimated.materialAssumption, estimated.massEstimate?.basis || fallback?.[4]].filter(Boolean).join(' '),
      sources: [...new Set([...(estimated.massEstimate?.sources || []), component.sourceUrl, component.evidence?.modeledMaterial?.url, !estimated.massEstimate && fallback?.[3]].filter(Boolean))],
    };
  });
  if (form === 'can' && parts.some(part => part.role === 'body')) planned.delete('body');
  for (const [role, material, mass, source, basis] of planned.values()) {
    const part = role === 'body' && (form === 'bottle' || form === 'can')
      ? estimatePackaging({ component: 'body', shape: form, material }, size, product)
      : null;
    const canStudy = form === 'can' ? estimatePackaging({ component: 'can', shape: 'can', material }, size, product) : null;
    parts.push({ role, material, assumed: true, mass: part?.massEstimate || mass, production: canStudy?.productionEstimate,
      basis: part?.massEstimate?.basis || basis, sources: part?.massEstimate?.sources || [source].filter(Boolean) });
  }
  return parts;
}

// WARM v16 manufacturing magnitudes (metric tons CO₂e per short ton).
// Mixed-material brackets use low/high material factors as scenario bounds.
const materialProduction = {
  pet: range(2.21), hdpe: range(1.52), ldpe: range(1.80), pp: range(1.54),
  glass: range(0.60), steel: range(3.64), aluminum: range(5.94, 11),
  corrugated: range(0.83, 0.85), boardBlend: range(0.83, 2.21),
  foilBlend: range(1.54, 11), film: range(1.54, 2.50),
};

function packProduction(part, form, size) {
  if (!part.mass || !materialProduction[part.material]) return null;
  const can = part.material === 'aluminum' && form === 'can' && part.role === 'body'
    ? estimatePackaging({ component: 'can', shape: 'can', material: 'aluminum' }, size).productionEstimate : null;
  if (part.production || can) {
    const study = part.production || can;
    return { ...range(study.grams), source: study.source };
  }
  return multiply(part.mass, multiply(materialProduction[part.material], range(1e6 / SHORT_TON_GRAMS)));
}

const MANILA = [120.97, 14.58];
const manilaDistance = milesBetween(MANILA, HONOLULU.point);
const LAUTOKA = [177.44, -17.60];
const lautokaDistance = milesBetween(LAUTOKA, HONOLULU.point);
const lautokaPortSource = 'https://fijiports.com.fj/wp-content/uploads/2024/04/Lautoka-Port-Information-Final.pdf';
const ports = {
  'United States': { name: 'Los Angeles / Long Beach', point: [-118.22, 33.74], sea: range(2490, 2750), road: range(50, 2800), country: 'United States' },
  Canada: { name: 'Vancouver', point: [-123.12, 49.29], sea: range(2700, 3050), road: range(80, 2800), country: 'Canada' },
  Mexico: { name: 'Manzanillo', point: [-104.32, 19.05], sea: range(3500, 4100), road: range(80, 1050), country: 'Mexico' },
  France: { name: 'Le Havre', point: [0.11, 49.48], sea: range(8800, 10700), road: range(100, 650), country: 'France' },
  'United Kingdom': { name: 'Southampton', point: [-1.40, 50.90], sea: range(8800, 10700), road: range(80, 550), country: 'United Kingdom' },
  Italy: { name: 'Genoa', point: [8.92, 44.41], sea: range(10300, 11900), road: range(100, 750), country: 'Italy' },
  China: { name: 'Shanghai', point: [121.55, 31.23], sea: range(5100, 5900), road: range(80, 1900), country: 'China' },
  Japan: { name: 'Yokohama', point: [139.65, 35.44], sea: range(3800, 4500), road: range(50, 750), country: 'Japan' },
  'South Korea': { name: 'Busan', point: [129.08, 35.10], sea: range(4400, 5200), road: range(50, 340), country: 'South Korea' },
  Philippines: { name: 'Manila', point: MANILA, sea: range(manilaDistance, manilaDistance * 1.20), road: range(0), country: 'Philippines', portStart: true },
  Taiwan: { name: 'Kaohsiung', point: [120.30, 22.61], sea: range(5000, 6000), road: range(50, 230), country: 'Taiwan' },
  Thailand: { name: 'Laem Chabang', point: [100.89, 13.08], sea: range(6400, 7700), road: range(70, 680), country: 'Thailand' },
  Fiji: { name: 'Lautoka', point: LAUTOKA, sea: range(lautokaDistance, lautokaDistance * 1.25),
    road: range(10, 120), country: 'Fiji', source: lautokaPortSource },
  Australia: { name: 'Sydney', point: [151.21, -33.87], sea: range(5000, 5800), road: range(80, 2000), country: 'Australia' },
  Germany: { name: 'Hamburg', point: [9.99, 53.55], sea: range(9200, 10900), road: range(80, 600), country: 'Germany' },
  Poland: { name: 'Gdańsk', point: [18.65, 54.35], sea: range(9400, 11400), road: range(70, 500), country: 'Poland' },
};
const locations = [
  [/\bgainesville,?\s+(?:ga|georgia)\b/i, [-83.83, 34.30], 'United States'], // Gainesville, GA city point (GNIS 2403675)
  [/\byaqara\b/i, [177.97111, -17.43131], 'Fiji'], // GeoNames Yaqara locality
  [/\bmannheim\b/i, [8.46694, 49.48910], 'Germany'], // GeoNames 2873891
  [/\bowensboro\b/i, [-87.1174, 37.7572], 'United States'], // U.S. Census incorporated-place internal point
  [/\bmodesto,? (?:california|ca)\b/i, [-121.0, 37.64], 'United States'],
  [/\bchattanooga\b/i, [-85.31, 35.05], 'United States'],
  [/\bjackson\b.*\b(tennessee|tn)\b/i, [-88.81, 35.61], 'United States'],
  [/\bhershey\b.*\b(pennsylvania|pa)\b/i, [-76.65, 40.29], 'United States'],
  [/\borrville\b/i, [-81.7742846, 40.8480229], 'United States'], // U.S. Census incorporated-place internal point
  [/\bcolumbus,? ohio\b/i, [-83.0, 39.96], 'United States'],
  [/\batlanta,? georgia\b/i, [-84.39, 33.75], 'United States'],
  [/\baustin,? texas\b/i, [-97.74, 30.27], 'United States'],
  [/\blos angeles\b/i, [-118.24, 34.05], 'United States'],
  [/\blong beach\b/i, [-118.22, 33.79], 'United States'],
  [/\bvillers[- ]écalles\b|\bvillers[- ]ecalles\b/i, [0.93, 49.54], 'France'],
  [/\balba\b/i, [8.04, 44.70], 'Italy'],
  [/\bbrantford\b/i, [-80.26, 43.14], 'Canada'],
  [/\bbelsk duży\b|\bbelsk duzy\b/i, [20.82, 51.83], 'Poland'],
  [/\buji ogura\b|宇治小倉工場/i, [135.784, 34.893], 'Japan'],
  [/\bhonolulu\b|\bo[ʻ’']?ahu\b/i, HONOLULU.point, 'United States'],
];
const aliases = { 'united states of america': 'United States', usa: 'United States', us: 'United States',
  uk: 'United Kingdom', 'great britain': 'United Kingdom', 'republic of korea': 'South Korea' };

function countryOf(text) {
  const cleaned = String(text || '').trim().toLowerCase().replace(/\s*\([^)]*\)\s*$/, '');
  const countryAlias = cleaned.split(/,\s*/).map(part => aliases[part]).find(Boolean);
  if (countryAlias) return countryAlias;
  return [...Object.keys(ports), 'India'].find(country => cleaned === country.toLowerCase() ||
    cleaned.endsWith(', ' + country.toLowerCase()) || cleaned.startsWith(country.toLowerCase() + ','));
}

export function milesBetween([lonA, latA], [lonB, latB]) {
  const rad = Math.PI / 180;
  const square = Math.sin((latB - latA) * rad / 2) ** 2 +
    Math.cos(latA * rad) * Math.cos(latB * rad) * Math.sin((lonB - lonA) * rad / 2) ** 2;
  return 3958.76 * 2 * Math.asin(Math.sqrt(Math.min(1, square)));
}

export function editionOnly(source, scope) {
  if (scope === 'package_edition') return true;
  try { return /(^|\.)(canmuseum\.com|cans\.ch)$/i.test(new URL(source).hostname); }
  catch { return false; }
}

export function candidateCountries(origin) {
  return [...new Set((origin?.candidates || []).filter(candidate => candidate.sourceUrl && !editionOnly(candidate.sourceUrl, candidate.originScope))
    .map(candidate => countryOf(candidate.country) || candidate.country || countryOf(candidate.location || candidate.name))
    .filter(Boolean))];
}

export function plausibleOriginCountries(origin, routes = []) {
  const reviewCountries = reviewRouteCandidates(origin).map(candidate =>
    candidate.country || locations.find(([pattern]) => pattern.test(candidate.city || candidate.name))?.[2]);
  return [...new Set([
    ...candidateCountries(origin),
    ...reviewCountries,
    ...routes.filter(route => route.source).map(route => route.country),
  ].filter(country => country && country !== 'Unknown'))];
}

export function reportedCountry(origin) {
  const source = origin?.countrySource;
  if (editionOnly(source?.url, source?.scope)) return '';
  const country = origin?.countryOfOrigin;
  if ((!source?.url && source?.scope !== 'Package label') || !country || country === 'Unknown') return '';
  const key = value => countryOf(value) || String(value).trim().toLowerCase();
  const alternatives = (origin.candidates || []).filter(candidate => candidate.scope === 'country_scenario' &&
    candidate.sourceUrl && candidate.country && key(candidate.country) !== key(country));
  const scope = source.scope;
  if (scope === 'product_family' && candidateCountries(origin).some(value => key(value) !== key(country))) return '';
  if (['exact_item', 'exact_model'].includes(scope) &&
      alternatives.some(candidate => candidate.originScope === scope || candidate.originScope === 'exact_item')) return '';
  return country;
}

function facilityRank(candidate) {
  if (candidate.confirmed) return 0;
  if (['review_factory', 'review_country'].includes(candidate.scope)) return 4;
  return candidate.scope === 'product_family' ? 1 : 2;
}

function reviewRouteCandidates(origin) {
  const reports = [...(origin?.researchHistory || []), origin?.latestResearch];
  const options = new Map();
  for (const report of reports) {
    for (const claim of report?.reviewed || []) {
      const source = claim.url || claim.proposedUrl;
      const factory = claim.field === 'factory';
      if (editionOnly(source, claim.scope) || claim.decision !== 'lead' || !claim.value || !URL.canParse(source)) continue;
      const url = new URL(source);
      if (!['https:', 'http:'].includes(url.protocol)) continue;
      const unverifiedLocation = factory && (claim.citationMissing || url.pathname === '/');
      if (!factory && url.pathname === '/') continue;
      if (!factory && !['country', 'countryOfOrigin'].includes(claim.field)) continue;
      const related = report.reviewed.find(other => ['country', 'countryOfOrigin'].includes(other.field) &&
        other.decision !== 'rejected' && (other.url || other.proposedUrl) === source && countryOf(other.value));
      const country = countryOf(claim.country || claim.value) || (factory && countryOf(related?.value));
      const name = factory ? claim.value : country;
      if (!name) continue;
      const key = [factory, name, source].join('|');
      options.set(key, { name, unverifiedLocation, city: claim.city, country, excerpt: claim.excerpt,
        sourceUrl: source, scope: factory ? 'review_factory' : 'review_country',
        supplierCountry: !factory && Boolean(claim.url && claim.excerpt) });
    }
  }
  return [...options.values()];
}

function freightRoutes(origin, cargo, references) {
  // NZ Ministry for the Environment, Tables 8.11 and 8.19: kg CO₂e per tonne-km.
  const roadFactor = range(0.105, 0.135);
  const localFactor = range(0.135, 0.39);
  const seaFactor = range(0.01266, 0.03675);
  const emissions = (miles, factor) => multiply(multiply(cargo, miles), multiply(factor, range(1.609344 / 1000)));
  const knownCountry = reportedCountry(origin);
  const country = knownCountry ? countryOf(knownCountry) : null;
  const namedPlace = knownCountry && locations.find(([pattern, , placeCountry]) =>
    pattern.test(knownCountry) && placeCountry === country);
  const reportedPlaces = namedPlace && origin.countrySource?.url ? [{
    name: knownCountry, city: knownCountry.match(namedPlace[0])[0].split(',')[0], country,
    scope: 'reported_locality', sourceUrl: origin.countrySource.url,
  }] : [];
  const candidates = [...(origin?.confirmedSource?.url && origin.confirmedFactory && origin.confirmedFactory !== 'Unknown'
    ? [{ name: origin.confirmedFactory, sourceUrl: origin.confirmedSource.url, confirmed: true,
      city: origin.confirmedSource.city, country: origin.confirmedSource.country }] : []),
    ...(origin?.candidates || []), ...(references || []), ...reportedPlaces, ...reviewRouteCandidates(origin)]
    .filter(candidate => candidate.sourceUrl && !editionOnly(candidate.sourceUrl, candidate.originScope) && !candidate.airHub)
    .sort((a, b) => facilityRank(a) - facilityRank(b) || Number(Boolean(b.supplierCountry)) - Number(Boolean(a.supplierCountry)));
  const seen = new Set();
  const choices = candidates.flatMap(candidate => {
    const label = candidate.location || candidate.name;
    const statedPlace = [candidate.city, label].filter(Boolean).join(', ');
    const reviewFactory = candidate.scope === 'review_factory';
    let known = locations.find(([pattern]) => pattern.test(statedPlace));
    if (!known && reviewFactory) {
      const places = locations.filter(([pattern]) => pattern.test(candidate.excerpt || ''));
      if (places.length === 1) [known] = places;
    }
    // A city and U.S. postal state in the cited text can support the country
    // route even when the map has no coordinates for that particular city.
    const citySuffix = reviewFactory && candidate.city && candidate.excerpt
      ?.split(candidate.city).slice(1).some(tail =>
        /^,\s*(?:AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b/.test(tail));
    const explicitCountry = countryOf(candidate.country || label) ||
      (country === 'United States' && citySuffix ? country : undefined);
    const candidateCountry = candidate.country ? explicitCountry : explicitCountry || known?.[2];
    if (!ports[candidateCountry]) return [];
    const point = known?.[2] === candidateCountry ? known[1] : null;
    const reviewCountry = candidate.scope === 'review_country';
    const countryOnly = ['country_scenario', 'review_country'].includes(candidate.scope);
    const differentCountry = Boolean(country && country !== candidateCountry);
    const alternativeFactory = differentCountry && !countryOnly && !candidate.confirmed;
    const reviewOnly = reviewFactory || reviewCountry || alternativeFactory;
    if ((differentCountry && !alternativeFactory && !reviewCountry) || (reviewCountry && country === candidateCountry) ||
        (reviewFactory && !point && !explicitCountry)) return [];
    const city = candidate.city || (reviewFactory
      ? (known && (label.match(known[0]) || candidate.excerpt?.match(known[0]))?.[0])
      : label.split(',')[0]);
    const facilityKey = reviewCountry ? 'review:' + candidateCountry : candidate.scope === 'reported_locality' ? 'locality:' + point.join(',') : countryOnly ? `country:${candidateCountry}` : point ? point.join(',') : label.toLowerCase();
    if (seen.has(facilityKey)) return [];
    seen.add(facilityKey);
    const rank = reviewOnly ? 4 : facilityRank(candidate);
    const locality = candidate.scope === 'reported_locality';
    const evidence = locality ? 'Reported manufacturing location' : reviewCountry ? 'Origin lead for your review' : reviewOnly ? 'Possible factory for your review' : candidate.confirmed ? 'Documented factory' : candidate.reference ? 'Published comparison factory'
      : countryOnly ? 'Sourced production country' : rank === 1 ? 'Documented product-family site'
        : candidate.scope === 'brand_facility' ? 'Possible brand facility' : 'Possible factory';
    const preferred = !differentCountry && origin?.reconciliation?.selected?.some(row =>
      row.url === candidate.sourceUrl && (reviewFactory && row.field === 'factory' && row.value === label ||
        reviewCountry && row.field === 'countryOfOrigin' && countryOf(row.value) === candidateCountry));
    return [{ label, city, rank, unverifiedLocation: candidate.unverifiedLocation, preferred, servesMarket: candidate.servesMarket, supplierCountry: candidate.supplierCountry, reviewOnly, factory: !countryOnly && !locality, reference: candidate.reference, port: ports[candidateCountry], point, source: candidate.sourceUrl,
      status: point ? `${evidence} · modeled route` : `${evidence} · freight uses ${ports[candidateCountry].name} and a modeled inland leg` }];
  });
  const port = ports[country];
  if (port && !choices.some(choice => choice.port === port && !choice.point && !choice.reviewOnly)) {
    choices.push({ label: port.name, port, status: origin?.countrySource?.scope === 'product_family'
      ? 'Assumed shipping hub for the estimated origin' : 'Assumed shipping hub for the reported country' });
  } else if (!knownCountry && !choices.length && !candidateCountries(origin).length) {
    const mainland = ports['United States'];
    choices.push({ label: mainland.name, port: mainland, status: 'Assumed U.S. mainland scenario' });
  }

  // A mapped origin can support a distance proxy even without a known port.
  if (knownCountry && !port) {
    const names = knownCountry.toLowerCase().split(/,\s*/);
    const mapped = worldCountries.find(row => row.names.some(name => names.includes(name.toLowerCase())));
    if (mapped) {
      const ring = mapped.polygons.map(polygon => polygon[0]).reduce((a,b) => a.length >= b.length ? a : b);
      const anchor = ring[0][0];
      const xs = ring.map(([lon]) => ((lon - anchor + 540) % 360) - 180);
      const ys = ring.map(([,lat]) => lat);
      const point = [((anchor + (Math.min(...xs) + Math.max(...xs))/2 + 540) % 360) - 180,
        (Math.min(...ys) + Math.max(...ys))/2];
      choices.push({ label: knownCountry, source: origin.countrySource?.url,
        status: 'Reported origin · straight-line freight estimate',
        port: { name: knownCountry, country: knownCountry, point, distanceProxy: true,
          portStart: true, sea: range(milesBetween(point, HONOLULU.point)), road: range(0) } });
    }
  }
  return choices.map(({ label, city, rank = 3, unverifiedLocation, preferred, servesMarket, supplierCountry, reviewOnly, factory, reference, port, point, status, source }) => {
    const local = point === HONOLULU.point;
    const sea = local ? range(0) : port.country === 'Japan'
      ? range(Math.max(port.sea.low, milesBetween(port.point, HONOLULU.point)), port.sea.high) : port.sea;
    const islandMiles = range(5, 35);
    const inland = local ? range(0) : point
      ? multiply(range(milesBetween(point, port.point)), range(1.10, 1.35))
      : port.road;
    const road = sum([inland, islandMiles]);
    return {
      label, city: point ? city : null, rank, unverifiedLocation, preferred, servesMarket, supplierCountry, reviewOnly, factory, reference, status, country: port.country, source, point: point || port.point,
      distanceProxy: Boolean(port.distanceProxy), port: local ? null : port.name, portStart: port.portStart, portPoint: local ? null : port.point,
      road, inland, islandMiles, sea,
      ...(cargo && sum([emissions(inland, roadFactor), emissions(islandMiles, localFactor), emissions(sea, seaFactor)])),
      basis: port.distanceProxy ? 'Approximate country-center distance to Honolulu priced at a container-ship emissions factor, plus Oʻahu delivery. Actual shipping lanes, port transfers and origin trucking are unknown.'
        : port.portStart && !point
        ? 'Manila to Honolulu great-circle distance with up to 20% added for an illustrative sea route. Includes Oʻahu delivery and excludes transport to Manila.'
        : port.country === 'Fiji'
        ? 'Lautoka to Honolulu straight-line sea distance with up to 25% added for route variation. Road includes Oʻahu delivery. Uses New Zealand government freight factors.'
        : 'Illustrative road and ocean distances. Road includes Oʻahu delivery. NZ Ministry for the Environment truck and container ship factors are used as mode proxies.',
      sources: [FREIGHT, ...(port.source ? [port.source] : []), ...(port.country === 'United States' && !local ? ['https://www.matson.com/matnav/services/hawaii.html'] : [])],
    };
  }).sort((a, b) => a.rank - b.rank
    || Number(Boolean(b.city)) - Number(Boolean(a.city))
    || (a.road.low + a.road.high + a.sea.low + a.sea.high) - (b.road.low + b.road.high + b.sea.low + b.sea.high));
}

export function partialFreightRoutes(product, components, excluded = []) {
  const quantity = footprintQuantity(product.size);
  const packed = product.retailPackWeightG;
  const net = product.deviceWeightG || product.manufacturerReport?.deviceWeightG ||
    (quantity && !quantity.liquid && quantity.contentsMass) || product.contentsMassEstimate?.grams;
  const parts = components.filter(part => part.massEstimate && !excluded.includes(componentInputKey('component', part)));
  const cargo = packed ? range(packed) : net ? sum([range(net), ...parts.map(part => part.massEstimate)]) : null;
  const modeledContents = !packed && !product.deviceWeightG && !product.manufacturerReport?.deviceWeightG && !quantity && product.contentsMassEstimate;
  const included = packed ? 'Reported retail pack' : [modeledContents?.basis || 'Item', ...parts.map(part => part.component || part.shape)].join(' + ');
  return modelRouteDistances(product.originFallback, cargo, packed ? product.retailPackWeightSource : modeledContents?.url || product.deviceWeightSource)
    .map(route => cargo ? { ...route, cargoBasis: included, cargoMass: cargo } : route);
}

// Compare documented supply alternatives at the same cargo mass.
export function supplyRange(routes, destination) {
  const sites = routes.filter(route => route.factory && route.servesMarket === destination &&
    route.source && Number.isFinite(route.low) && Number.isFinite(route.high));
  if (new Set(sites.map(site => site.label)).size < 2) return null;
  return {
    low: Math.min(...sites.map(site => site.low)),
    high: Math.max(...sites.map(site => site.high)),
    overlap: Math.max(...sites.map(site => site.low)) <= Math.min(...sites.map(site => site.high)),
    sameMode: new Set(sites.map(site => site.mode || (site.sea?.high ? 'sea' : 'road'))).size === 1,
    count: sites.length,
  };
}

export function modelRouteDistances(origin, itemMassG, massSource) {
  const itemMass = itemMassG?.low > 0 ? itemMassG : itemMassG > 0 ? range(itemMassG) : null;
  const reported = reportedCountry(origin);
  const reportedName = reported.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
  const airRoutes = (origin?.candidates || []).filter(candidate =>
    candidate.airHub && (!reportedName || candidate.country.toLowerCase() === reportedName));
  const modeledAirRoutes = airRoutes.map(({ name, country, scope, sourceUrl, airHub }) => {
      const directMiles = milesBetween(airHub.point, HONOLULU.point);
      const airMiles = range(directMiles, directMiles * 1.15);
      // NZ Ministry for the Environment, Table 8.17, long-haul freight without radiative forcing.
      const freightFactor = 0.5313;
      const freight = itemMass
        ? { ...multiply(multiply(airMiles, itemMass), range(1.609344 * freightFactor / 1000)), itemMassG: itemMass.low }
        : {};
      return {
        label: name, country, rank: scope === 'product_family' ? 1 : 2, source: sourceUrl,
        point: airHub.point, portPoint: airHub.point, port: airHub.name, portStart: true,
        mode: 'air', airMiles, ...freight, status: 'Illustrative air-freight scenario',
        basis: 'Airport-to-airport great-circle distance plus up to 15% for route variation. Air freight uses NZ Table 8.17 without a radiative forcing multiplier. Factory-to-airport transport and local delivery are outside the estimate.',
        sources: [sourceUrl, airHub.sourceUrl, massSource, FREIGHT].filter(Boolean),
      };
    });
  const country = countryOf(reported);
  const modeledSeaRoutes = freightRoutes(origin, itemMass, [])
    .filter(route => (route.distanceProxy || route.reviewOnly || (country ? route.country === country : route.rank < 3 || Boolean(itemMass) && route.status === 'Assumed U.S. mainland scenario')) &&
      !modeledAirRoutes.some(air => air.country === route.country))
    .map(route => itemMass ? { ...route, itemMassG: itemMass.low, massSource } : route);
  const support = new Map();
  for (const lead of reviewRouteCandidates(origin).filter(lead => lead.supplierCountry)) {
    const hosts = support.get(lead.country) || new Set();
    hosts.add(new URL(lead.sourceUrl).hostname.toLowerCase().replace(/^www\./, ''));
    support.set(lead.country, hosts);
  }
  return [...modeledAirRoutes, ...modeledSeaRoutes].map(route => ({
    ...route, reportedOrigin: Boolean(country && route.country === country),
    supportingSites: support.get(route.country)?.size || 0,
  }));
}

function sortingCart(part, form) {
  return oahuContainerSorting({ shape: part.shape || form, component: part.component || part.role, material: part.material })?.cart;
}

function wasteRate(part, path, form) {
  const key = part.material;
  const factorKey = ['steel', 'aluminum'].includes(key) ? key + 'Can' : key;
  const cart = sortingCart(part, form);
  if (path === 'recycling' && cart !== 'gray' && cart !== 'blue') return null;
  const treatment = path === 'recycling' && cart === 'gray' ? 'gray' : path;
  const factor = wasteFactors[factorKey]?.[treatment];
  if (factor !== undefined) return range(factor);
  if (key === 'boardBlend') return treatment === 'gray' ? range(50, 2800) : range(20, 1000);
  if (key === 'foilBlend') return treatment === 'gray' ? range(10, 2800) : range(20);
  if (key === 'film') return treatment === 'gray' ? range(2050, 2800) : range(20);
  return null;
}

function publishedFactoryReferences(product) {
  // A published product-family example supports a route comparison only.
  const isLays = /\blay['’]s\b/i.test(product.brand || '');
  const isPotatoChips = /\bpotato[- ](?:chips|crisps)\b/i.test(product.productName || '');
  if (!isLays || !isPotatoChips) return [];
  return [{
    location: 'Modesto, California, United States',
    sourceUrl: 'https://www.pepsico.com/newsroom/press-releases/2011/pepsicos-frito-lay-modesto-facility-celebrates-becoming-californias-first-existing-food-manufacturing-site-to-achieve-leed-gold',
    reference: true,
  }];
}

export function footprintQuantity(size) {
  let text = primaryMassQuantity(size);
  const dualVolume = /^(.+?)\s*\(\s*(\d+(?:[.,]\d+)?)\s*(pt|fl\.?\s*oz\.?)\s*\)$/i.exec(text);
  if (dualVolume) {
    const primaryMl = volumeMl(dualVolume[1]);
    const alternateMl = Number(dualVolume[2].replace(',', '.')) * (/^pt$/i.test(dualVolume[3]) ? 473.176473 : 29.5735295625);
    if (primaryMl > 0 && Math.abs(primaryMl - alternateMl) / primaryMl <= 0.05 &&
        /^\d+(?:[.,]\d+)?\s*(?:ml|l|fl\.?\s*oz\.?)$/i.test(dualVolume[1].trim())) text = dualVolume[1].trim();
  }
  const quantity = '(\\d+(?:[.,]\\d+)?\\s*(?:fl\\.?\\s*oz\\.?|mL|L|kg|mg|g|oz|lb))';
  const byUnit = new RegExp('^' + quantity + '\\s*[x×]\\s*(\\d+)\\s*$', 'i').exec(text);
  const byCount = new RegExp('^(\\d+)\\s*[x×]\\s*' + quantity + '\\s*$', 'i').exec(text);
  const unitSize = (byUnit?.[1] || byCount?.[2] || new RegExp('^' + quantity + '$', 'i').exec(text)?.[1])?.replace(',', '.');
  if (!unitSize) return null;
  const count = Number(byUnit?.[2] || byCount?.[1] || 1);
  const ml = volumeMl(unitSize);
  const unitMass = ml ?? grams(unitSize);
  if (!(unitMass > 0) || !Number.isSafeInteger(count) || count < 1) return null;
  return { unitSize, unitMass, count, contentsMass: count * unitMass, liquid: ml !== null };
}

export function modelLifecycle(product, components = [], excludedInputs = []) {
  const quantity = footprintQuantity(product.size);
  if (!quantity || quantity.contentsMass > 50000) return null;
  const { unitSize, unitMass, count, contentsMass, liquid } = quantity;
  const contents = range(contentsMass);
  const production = productionFor(product, contents, liquid);
  if (!production) return null;
  const unitProduct = { ...product, size: unitSize };
  const innerComponents = count === 1 ? components : components.flatMap(component => {
    if (/\b(?:outer|shipping|case)\b/i.test(component.component || '')) return [];
    const perUnit = component.weightEvidence?.filter(reading => reading.retailPackCount === count)
      .map(reading => ({ ...reading, grams: reading.grams / count }));
    return perUnit?.length ? [{ ...component, weightG: null, weightEvidence: perUnit }] : [];
  });
  const form = packageForm(unitProduct, innerComponents, liquid);
  const parts = assumedComponents(form, unitSize, range(unitMass), innerComponents, unitProduct);
  // A multipack barcode may describe outer packaging. Only scale the comparable
  // inner packages because their basis is explicitly one unit.
  const modeled = parts.filter(part => !part.assumed || !excludedInputs.includes('pack:' + part.role)).map(part => {
    const making = packProduction(part, form, unitSize);
    return { ...part, mass: part.mass && multiply(part.mass, range(count)),
      making: making && { ...multiply(making, range(count)), source: making.source } };
  });
  if (!parts.length || modeled.some(part => !part.mass || !part.making)) return null;

  const packageMass = sum(modeled.map(part => part.mass));
  const packing = modeled.length ? {
    ...sum(modeled.map(part => part.making)),
    basis: count > 1
      ? `${count} comparable inner packages · ${form}. Outer pack and shipping materials are outside this estimate.`
      : `Retail ${form} · ${parts.map(part => part.role).join(', ')}. Material manufacturing factors and comparable weights. Packaging used only for shipping is excluded.`,
    sources: [...new Set([WARM, ...modeled.flatMap(part => [...part.sources, part.making.source].filter(Boolean))])],
  } : null;
  const routes = freightRoutes(product.originFallback, product.retailPackWeightG ? range(product.retailPackWeightG) : sum([contents, packageMass]), [...(product.freightReferences || []), ...publishedFactoryReferences(product)]);
  const disposal = Object.fromEntries(['recycling', 'gray', 'landfill'].map(path => {
    const contributions = modeled.map(part => {
      const factor = wasteRate(part, path, form);
      return factor ? multiply(multiply(part.mass, factor), range(1 / (SHORT_TON_GRAMS / 1000))) : null;
    });
    const basis = path === 'recycling'
      ? 'Scenario: move and sort eligible components for recycling. Other parts follow gray-cart trash. Recycling benefits are excluded.'
      : 'EPA national treatment factors; local collection or facility emissions may differ.';
    return [path, contributions.length && contributions.every(Boolean) ? { ...sum(contributions), basis, sources: [EPA] } : null];
  }));
  const blueCartAcceptedParts = modeled.length && modeled.every(part => ['blue','gray'].includes(sortingCart(part, form))) ? modeled.filter(part => sortingCart(part, form) === 'blue').length : null;
  return { production, packing, routes, disposal, packageMass, form, count, blueCartAcceptedParts,
    parts: modeled.map(({ role, material, mass, basis, sources, assumed }) => ({ role, material, mass, basis, sources, assumed })) };
}

export function componentInputKey(type, { component, shape, material }) {
  return JSON.stringify([type, component || shape, material].map(value => String(value || '').trim().toLowerCase()));
}

export function partialFootprint(product, route, disposalPath, wrapperWaste, excludedInputs = []) {
  const size = product.size === 'Unknown' && product.capacityEstimate?.kind === 'mass'
    ? product.capacityEstimate.value : product.size;
  const quantity = footprintQuantity(size);
  const production = quantity ? productionFor(product, range(quantity.contentsMass), quantity.liquid) : null;
  const components = (product.packaging?.components || []).filter(part => !excludedInputs.includes(componentInputKey('component', part)));
  if (excludedInputs.includes('wrapper')) wrapperWaste = null;
  const packing = components.map(component => ({
    component,
    estimate: packProduction({
      role: componentRole(component), material: component.materialKey, mass: component.massEstimate,
      production: component.productionEstimate,
    }, '', product.size),
  })).filter(part => part.estimate);
  const waste = components.filter(part => part.waste?.[disposalPath]);
  const disposal = wrapperWaste || (waste.length ? sum(waste.map(part => part.waste[disposalPath])) : null);
  const productParts = product.productImpacts?.filter(part => part.climate?.range && !excludedInputs.includes(componentInputKey('material', part))) || [];
  const stages = [
    !production && productParts.length && {
      key: 'production', label: 'Make the modeled product materials',
      estimate: sum(productParts.map(part => part.climate.range)),
      sources: productParts.flatMap(part => [
        part.climate.source, part.materialSource, part.weightSource, part.modeledMass?.area?.url, ...(part.modeledMass?.sources || []),
      ]),
    },
    production && { key: 'production', label: 'Make the product', estimate: production, sources: production.sources },
    packing.length && { key: 'packing', label: 'Make the modeled packaging materials', estimate: sum(packing.map(part => part.estimate)),
      sources: packing.flatMap(({ component, estimate }) => [estimate.source || WARM, ...(component.massEstimate?.sources || [])]) },
    route?.itemMassG && { key: 'freight', label: 'Ship the item to Oʻahu', estimate: route, sources: route.sources },
    disposal && { key: 'disposal', label: 'Treat the modeled packaging', estimate: disposal,
      basis: [...new Set(waste.map(part => part.wasteBasis).filter(Boolean))].join(' '),
      sources: [...waste.map(part => part.wasteSource),
        ...(wrapperWaste ? Object.values(product.packaging?.wrapperScenario?.sources || {}) : [])] },
  ].filter(Boolean);
  return stages.length ? { ...sum(stages.map(stage => stage.estimate)), stages } : null;
}

export function scenarioFootprint(stages, excluded = [], divisor = 1) {
  const selected = stages.filter(({ key, estimate }) => estimate &&
    Number.isFinite(estimate.low) && Number.isFinite(estimate.high) && !excluded.includes(key))
    .map(stage => ({ ...stage, estimate: multiply(stage.estimate, range(1 / divisor)) }));
  return selected.length ? { ...sum(selected.map(stage => stage.estimate)), stages: selected } : null;
}

export function lifecycleTotal(model, routeIndex, path) {
  const route = model?.routes[routeIndex];
  if (!model) return null;
  const base = sum([model.production, model.packing, route].filter(Boolean));
  const disposal = model.disposal[path];
  return { ...sum(disposal ? [base, disposal] : [base]), throughDisposal: Boolean(disposal) };
}

// This catalog alias describes a can. Its trailing code supplies no verified size or flavor.
export function readableProductName(name) {
  return /^coca[ -]cola can cokes lg$/i.test(String(name || '').trim()) ? 'Coca-Cola can' : name;
}
