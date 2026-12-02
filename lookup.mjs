// LitterTrail: look up one UPC/EAN in Open Food Facts and print catalog fields.
const barcode = (process.argv[2] ?? '').trim();

if (process.argv.length !== 3 || !/^\d+$/.test(barcode)) {
  console.error('Usage: node lookup.mjs <UPC-or-EAN-digits>');
  process.exit(1);
}

const url = `https://world.openfoodfacts.org/api/v0/product/${barcode}.json`;

let data;
try {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'LitterTrail - Version 1.0' },
    signal: AbortSignal.timeout(15000),
  });
  data = await res.json();
  if (data.status === 0) {
    console.log(`No match for barcode ${barcode}.`);
    process.exit(0);
  }
  if (data.status !== 1 || !data.product) {
    console.error(`Lookup failed: unexpected response (HTTP ${res.status}).`);
    process.exit(1);
  }
} catch (err) {
  console.error(`Lookup failed: ${err.message}`);
  process.exit(1);
}

const val = (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : 'Unknown');
const p = data.product;

let markets = val(p.countries);
if (markets === 'Unknown' && Array.isArray(p.countries_tags) && p.countries_tags.length > 0) {
  markets =
    p.countries_tags.map((t) => String(t).split(':').pop().trim()).filter(Boolean).join(', ') ||
    'Unknown';
}

const source = val(p.url || p.link);
const sourceLink = source === 'Unknown' ? `https://world.openfoodfacts.org/product/${barcode}` : source;

console.log(`Barcode: ${barcode}`);
console.log(`Product name: ${val(p.product_name || p.product_name_en)}`);
console.log(`Brand: ${val(p.brands)}`);
console.log(`Size: ${val(p.quantity)}`);
console.log(`Ingredients: ${val(p.ingredients_text || p.ingredients_text_en)}`);
console.log(`Markets: ${markets}`);
console.log(`Manufacturing place: ${val(p.manufacturing_places)}`);
console.log(`Ingredient origins: ${val(p.origins)}`);
console.log(`Source: ${sourceLink}`);
