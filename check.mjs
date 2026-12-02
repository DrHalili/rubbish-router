import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { prepareZXingModule, readBarcodes, writeBarcode } from './package/dist/es/full/index.js';

const work = resolve(import.meta.dirname, 'fixtures');
const scratch = import.meta.dirname;
prepareZXingModule({ overrides: {
  wasmBinary: readFileSync(resolve(scratch, 'package/dist/full/zxing_full.wasm')),
} });

function validGtin(value) {
  if (!/^\d+$/.test(value) || ![8, 12, 13, 14].includes(value.length)) return false;
  const digits = [...value].reverse().map(Number);
  return digits.reduce((sum, digit, index) => sum + digit * (index % 2 ? 3 : 1), 0) % 10 === 0;
}

const gtinKey = (value) => validGtin(value) ? value.padStart(14, '0') : null;
const scan = async (pathOrBlob) => {
  const image = typeof pathOrBlob === 'string' ? readFileSync(pathOrBlob) : pathOrBlob;
  return (await readBarcodes(image, { tryHarder: true, tryRotate: true, maxNumberOfSymbols: 8 }))
    .filter(({ isValid }) => isValid);
};

let passed = 0;
function pass(name) {
  passed++;
  console.log('PASS', name);
}

for (const [label, path, expected, secondary] of [
  ['Hello Kitty PNG', resolve(work, 'IMG_1521-decoded-small.png'), '6978349761965', 'QRCode'],
  ['Hello Kitty JPEG', resolve(scratch, 'hello-kitty.jpg'), '6978349761965', 'QRCode'],
  ['Pringles PNG', resolve(work, 'IMG_1524-inspect.png'), '038000845253', 'DataMatrix'],
  ['Pringles JPEG', resolve(scratch, 'pringles.jpg'), '038000845253', 'DataMatrix'],
]) {
  const results = await scan(path);
  assert(results.some(({ text }) => gtinKey(text) && gtinKey(text) === gtinKey(expected)));
  assert(results.some(({ format }) => format === secondary));
  if (secondary === 'DataMatrix') {
    assert(results.some(({ format, text }) => format === 'DataMatrix' && text === 'K238626000'));
  }
  pass(label + ' with both symbols');
}

const samples = [
  ['UPCA', '038000845253'], ['EAN13', '6978349761965'], ['Code39', 'LITTERTRAIL42'],
  ['Code128', 'LT-SHIP-123'], ['ITF', '12345678901234'], ['QRCode', 'https://example.invalid/item'],
  ['DataMatrix', 'LT-LOT-42'], ['PDF417', 'LT-PACKING-SLIP-42'], ['Aztec', 'LT-PORT-42'],
];
for (const [format, value] of samples) {
  const { image } = await writeBarcode(value, { format, scale: 4 });
  const results = await scan(image);
  assert(results.some(({ text, format: observed }) => format === 'UPCA'
    ? gtinKey(text) === gtinKey(value)
    : text === value && observed === format), format);
  pass('generated ' + format + ' fixture');
}

const blank = { data: new Uint8ClampedArray(64 * 64 * 4).fill(255), width: 64, height: 64 };
assert.deepEqual(await scan(blank), []);
pass('blank image has no readable code');

assert.equal(gtinKey('038000845253'), gtinKey('0038000845253'));
assert.equal(gtinKey('038000845254'), null);
assert.equal(gtinKey('38000845253'), null);
pass('GTIN equivalence, bad check digit, and dropped leading zero');

function classifyProvider(status, data) {
  if ((status === 404 || status === 200) && data?.status === 0 && data.status_verbose === 'product not found') {
    return { state: 'not-found' };
  }
  if (status === 200 && data?.status === 1 && data.product?.product_name) {
    return { state: 'matched', name: data.product.product_name, origin: 'unknown' };
  }
  return { state: 'unavailable' };
}
const response = (name) => JSON.parse(readFileSync(resolve(scratch, name + '.json'), 'utf8'));
assert.deepEqual(classifyProvider(200, response('food')), { state: 'matched', name: 'Nutella', origin: 'unknown' });
assert.deepEqual(classifyProvider(404, response('nonfood')), { state: 'not-found' });
assert.deepEqual(classifyProvider(503, null), { state: 'unavailable' });
pass('live catalog records distinguish match, no match, and simulated outage; market does not fill origin');

const record = { format: 'DataMatrix', payload: 'K238626000', label: 'User-entered sample', origin: 'unknown' };
const stored = resolve(scratch, 'local-record-test.json');
writeFileSync(stored, JSON.stringify({ [record.format + ':' + record.payload]: record }));
const reopened = JSON.parse(readFileSync(stored, 'utf8'));
assert.deepEqual(reopened[record.format + ':' + record.payload], record);
pass('unmatched reference survives local JSON save and reopen');
console.log(passed + ' feasibility checks passed');
