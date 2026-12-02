import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import http from 'node:http';

const dir = mkdtempSync(join(tmpdir(), 'rr-workers-'));
try {
  process.env.EMBER_ENABLED = '1';
  process.env.MUSE_API_KEY = 'local-mock-key';
  process.env.MUSE_EMBER_ENDPOINT = 'https://ember-mock.invalid/responses';
  const checkBudget = process.argv.includes('budget');
  const checkReview = process.argv.includes('review');
  const soapCode = '011111611207';
  const soapReport = 'https://test-evidence.invalid/example/environmental-report.pdf';
  const tissueCode = '036000542899';
  process.env.EMBER_STATE_PATH = join(dir, 'state.json');
  writeFileSync(process.env.EMBER_STATE_PATH, JSON.stringify({ version: 1, spend: {}, products: {}, localCeiling: 1 }));
  let handler;
  http.createServer = callback => {
    handler = callback;
    return { listen() {} };
  };
  const hasModel = process.argv.includes('model');
  const forceMiss = process.argv.includes('miss');
  const unsourced = process.argv.includes('unsourced');
  const provisional = process.argv.includes('lead') || unsourced;
  const checkReconciliation = process.argv.includes('reconcile');
  const weightCode = '036000123234';
  const refreshCode = '036000291452';
  let refreshCalls = 0;
  const identifiedCode = '123456789012';
  const unknownCode = '012345678905';
  const autoCode = '195950626186';
  const nextUnknownCode = '198168574362';
  const watchBlueCode = '198168574379';
  const watchProCode = '198168574386';
  const foodCode = '034000002382';
  const sparseFoodCode = '198168574331';
  const ubeCode = '198168574324';
  const titleWeightCode = '198168574348';
  const multipackCode = '198168574355';
  const calls = [];
  let active = 0, peak = 0;
  globalThis.fetch = async (address, options) => {
    const url = new URL(address);
    if (url.hostname === 'world.openfoodfacts.org') {
      for (const [code, count] of [['041333825014', 8], ['041333825021', 4]]) {
        if (url.pathname.includes(code)) return Response.json({status: 1, product: {
          product_name: `Duracell Coppertop MN1500-B${count} AA LR6 alkaline batteries - ${count} Piece Retail Card`,
          brands: 'Duracell',
        }});
      }
      if (url.pathname.includes(weightCode)) return Response.json({ status: 1, product: {
        product_name: 'Example Sparkling Water', brands: 'Example', quantity: '500 ml', manufacturing_places: 'United States',
        ingredients_text: 'carbonated water',
      } });
      if (url.pathname.includes(refreshCode)) return Response.json(++refreshCalls === 1
        ? { status: 0 } : { status: 1, product: { product_name: 'Recovered catalog result' } });
      if (url.pathname.includes(watchBlueCode) || url.pathname.includes(watchProCode)) return Response.json({
        status: 1, product: {
          product_name: url.pathname.includes(watchBlueCode) ? 'Example Toy Watch — Navy Blue' : 'Example Toy Watch Pro — Navy Blue',
          brands: 'Example',
        },
      });
      if (url.pathname.includes(foodCode)) return Response.json({
        status: 1, product: { product_name: 'Example cookies and creme candy bar', brands: "Hershey's" },
      });
      if (url.pathname.includes(sparseFoodCode) || url.pathname.includes(ubeCode)) return Response.json({
        status: 1, product: { product_name: 'Ube Cream',
          brands: url.pathname.includes(sparseFoodCode) ? 'Example Spirits' : 'Agimat at Ugat',
          origins: 'Philippines', countries: 'Germany' },
      });
      if ([titleWeightCode, multipackCode].some(code => url.pathname.includes(code))) return Response.json({
        status: 1, product: { product_name: url.pathname.includes(titleWeightCode)
          ? 'Example Sea Salt Potato Chips (71 grams)' : 'Example Sea Salt Potato Chips 6 × 71 g',
          ingredients_text: 'Potatoes, oil, salt' },
      });
      return Response.json(url.pathname.includes(identifiedCode) ? {
        status: 1, product: { product_name: hasModel ? 'Example Sparkling Water SW-500' : 'Example Sparkling Water', brands: 'Unknown',
          quantity: '500 ml', ingredients_text: 'carbonated water', countries: 'United States' },
      } : { status: 0 });
    }
    assert.equal(url.origin, 'https://ember-mock.invalid');
    const payload = JSON.parse(options.body);
    const inputs = JSON.parse(payload.input[0].content);
    calls.push(inputs);
    if (inputs.barcode === autoCode) {
      assert.equal(payload.max_tool_calls, 1);
      assert.equal(payload.max_output_tokens, 768);
      assert.equal(inputs.alternateSearch, undefined);
    } else {
      assert.equal(payload.max_tool_calls, 2);
    }
    active++;
    peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 15));
    active--;
    const sourceURL = 'https://test-evidence.invalid/' + inputs.barcode;
    const finding = (field, value, quote, extra = {}) => ({
      field, value, quote, scope: 'exact_item', sourceURL, matchedGTIN: inputs.barcode, ...extra,
    });
    let findings;
    if (checkReview && inputs.barcode === soapCode) {
      findings = inputs.gap.type === 'identity' ? [
        finding('productName', 'Example Sensitive Beauty Bar 2 Bars 3.75 oz',
          `UPC ${soapCode}. Example Sensitive Beauty Bar 2 Bars 3.75 oz.`, { brand: 'Example' }),
      ] : inputs.worker === 'Packaging' ? [
        finding('shape', 'Box', `UPC ${soapCode}. The bars come in a box.`, { component: 'Carton' }),
        finding('emptyWeight', 9, `UPC ${soapCode}. Empty cartons weigh 9 g each.`, { component: 'Carton', unit: 'g' }),
      ] : inputs.worker === 'Product construction' ? [
        finding('lifecycleTotal', 1.5, `Example product environmental report. UPC ${soapCode}. Total lifecycle emissions 1500 g CO2e for 1 year of use. Covers manufacturing, transportation, use, and disposal.`, {
          sourceURL: soapReport, unit: 'kg CO2e', years: 1, page: 2,
          covers: ['manufacturing', 'transportation', 'use', 'end_of_life'],
        }),
        finding('lifecycleTotal', 99, `Example product environmental report. UPC ${soapCode}. Total lifecycle emissions 1500 g CO2e. Covers manufacturing and disposal.`, {
          sourceURL: soapReport, unit: 'kg CO2e', covers: ['manufacturing', 'end_of_life'],
        }),
      ] : [];
    } else if (checkReview && inputs.barcode === tissueCode) {
      findings = inputs.worker === 'Factory' ? [
        finding('factory', 'Kimberly-Clark Nanjing plant',
          'Kimberly-Clark manufactures tissues at its plant in Nanjing, China.',
          { scope: 'brand_facility', matchedGTIN: null, city: 'Nanjing', country: 'China' }),
      ] : inputs.worker === 'Product construction' ? [
        finding('productMaterial', 'Plant fibers', 'Kleenex Lotion Facial Tissues are made from plant fibers.',
          { scope: 'product_family', matchedGTIN: null, matchedProductFamily: 'Kleenex Lotion Facial Tissues', component: 'Product' }),
      ] : [];
    } else if (inputs.barcode === sparseFoodCode) {
      const family = { scope: 'product_family', matchedGTIN: null, matchedProductFamily: 'Ube Cream Liqueur' };
      findings = [];
      if (inputs.worker === 'Identity and origin') findings = [
        finding('countryOfOrigin', 'Germany', 'Example Spirits Ube Cream Liqueur sold in Germany.', family),
        finding('countryOfOrigin', 'Philippines', 'Example Spirits Ube Cream Liqueur crafted in the Philippines and Japan.', family),
        finding('countryOfOrigin', 'Japan', 'Example Spirits Ube Cream Liqueur crafted in the Philippines and Japan.', family),
        finding('countryOfOrigin', 'Indonesia', 'Example Spirits Ube Cream Liqueur bottled in Indonesia.', family),
      ];
      if (inputs.worker === 'Packaging') findings = [
        finding('capacity', 350, 'Example Spirits Ube Cream Liqueur multipack 2×350 mL.', { ...family, unit: 'mL' }),
        finding('capacity', 700, 'Example Spirits Ube Cream Liqueur 700 mL bottle.', { ...family, unit: 'mL' }),
        finding('material', 'Glass', 'Example Spirits Ube Cream Liqueur in a glass bottle.', { ...family, component: 'Bottle', matchedShape: 'Bottle' }),
        finding('weight', 400, 'Example Spirits Ube Cream Liqueur bottle 400 g.', { ...family, component: 'Bottle', unit: 'g' }),
      ];
    } else if (inputs.worker === 'Food label') {
      assert.equal(inputs.barcode, foodCode);
      assert.equal(inputs.suggestedSearch, 'site:smartlabel.hersheys.com "034000002382"');
      assert.match(inputs.alternateSearch, /candy bar.*official product ingredients/);
      findings = [
        finding('ingredients', 'Sugar, milk, wheat', '', { scope: null, matchedGTIN: null }),
        finding('ingredients', 'Sugar, milk, wheat', 'Ingredients: Sugar, milk, wheat.', { matchedGTIN: null }),
        finding('ingredients', 'Cocoa', 'UPC 034000002405. Ingredients: Cocoa.', { matchedGTIN: '034000002405' }),
        finding('productMaterial', 'Milk', 'Ingredients include milk.', {
          scope: 'product_family', matchedGTIN: null, matchedProductFamily: 'Example cookies and creme candy bar',
          component: 'Product',
        }),
      ];
    } else if (inputs.worker === 'Packaging') {
      assert(inputs.missingFields.every(gap => ['shape', 'material', 'weight_exact', 'weight_comparable', 'capacity', 'netWeight', 'construction'].includes(gap.type)));
      assert(payload.instructions.includes('retail packaging component'));
      findings = [
        finding('shape', '500 mL upright bottle', '123456789012 500 ml bottle', { component: null }),
        finding('material', 'PET', '123456789012. The bottle is made from PET.', { component: null }),
        finding('material', 'Paper', '123456789012. Paper contents. Product packaging: bottle.', { component: null }),
        finding('emptyWeight', 581, '123456789012 bottle. Item weight: 581 g.', { component: null, unit: 'g' }),
        finding('weight', 19, '500 ml PET bottle, empty weight 19 g',
          { component: 'body', unit: 'g', scope: 'similar_package', matchedGTIN: null,
            matchedMaterial: 'PET', matchedShape: 'bottle', matchedSize: '500 ml' }),
        finding('country', 'United States', '123456789012 Made in the USA'),
        finding('emptyWeight', 500, '123456789012. Empty bottle weight: 19 g.', { component: 'body', unit: 'g' }),
        finding('material', 'Glass', '123456789012 1 L glass bottle', { component: 'body', matchedSize: '1 L' }),
        finding('material', 'Polypropylene', '123456789012 bottle lid: polypropylene',
          { component: 'lid', sourceURL: 'supplier.invalid' }),
      ];
      if (inputs.barcode === unknownCode) findings = [
        finding('material', 'Paperboard', 'TW50 retail box: paperboard', {
          scope: 'exact_model', matchedGTIN: null, matchedModel: 'TW50', component: 'Box',
        }),
      ];
    } else if (inputs.worker === 'Product construction') {
      assert(inputs.missingFields.every(gap => gap.type === 'construction'));
      findings = [
        finding('productMaterial', 'ABS', 'TW50 case made of ABS', { scope: 'exact_model', matchedGTIN: null, matchedModel: 'TW50', component: 'Case' }),
        finding('productWeight', 12, 'TW50 case weighs 12 g', { scope: 'exact_model', matchedGTIN: null, matchedModel: 'TW50', component: 'Case', unit: 'g' }),
      ];
      if (inputs.barcode === watchBlueCode) {
        const comparable = { scope: 'similar_component', component: 'Lens', matchedMaterial: 'Glass',
          matchedProductFamily: 'Toy Watch', matchedGTIN: null, unit: 'g' };
        assert(inputs.knownConstruction.some(part => part.component === 'Lens' && part.value === 'Glass'));
        findings = [
          finding('productWeight', 2, 'Example Toy Watch replacement glass lens weighs 2 g.', comparable),
          finding('productWeight', 3, 'Example Toy Watch spare glass lens weighs 3 g.', comparable),
          finding('productWeight', 100, 'Example Toy Watch with glass lens: total weight 100 g.', comparable),
          finding('productWeight', 70, 'Example Toy Watch plastic lens weighs 70 g.', comparable),
          finding('productWeight', 99, 'Example Toy Watch Pro replacement glass lens weighs 99 g.',
            { ...comparable, matchedProductFamily: 'Toy Watch Pro' }),
        ];
      }
      if (inputs.barcode === unknownCode) {
        const productLine = { scope: 'product_family', matchedGTIN: null, matchedProductFamily: 'Toy Watch' };
        findings.push(
          finding('productMaterial', 'Glass', 'The lens is made of glass.', { ...productLine, component: 'Lens' }),
          finding('productMaterial', 'Steel', 'The lens is made of steel.', {
            ...productLine, matchedProductFamily: 'Toy Watch Pro', component: 'Lens',
          }),
          finding('productWeight', 2, 'Example Toy Watch glass lens weight 2 g.', { ...productLine, component: 'Lens', unit: 'g' }),
          finding('material', 'Paper fiber', 'Example Toy Watch uses a paper fiber retail insert.', { ...productLine, component: 'Insert' }),
        );
      }
    } else if (inputs.worker === 'Factory') {
      assert(inputs.missingFields.every(gap => ['factory', 'factory_exact'].includes(gap.type)));
      findings = [
        finding('factory', 'Modesto, California, United States',
          'Example manufactures beverages at its Modesto facility.', { scope: 'brand_facility', matchedGTIN: null }),
        finding('factory', 'Hershey, Pennsylvania, United States',
          'The Hershey facility produces Example sparkling water.', {
            scope: 'product_family', matchedProductFamily: 'sparkling water', matchedGTIN: null,
          }),
        finding('factory', 'Atlanta, Georgia, United States',
          'The Atlanta facility produces orange soda.', {
            scope: 'product_family', matchedProductFamily: 'orange soda', matchedGTIN: null,
          }),
      ];
      if (inputs.barcode === foodCode) findings = [
        finding('factory', 'Hershey, Pennsylvania, United States', 'This factory produces the Example cookies and creme candy bar.',
          { scope: 'product_family', matchedProductFamily: 'cookies and creme candy bar', matchedGTIN: null }),
      ];
    } else {
      assert.equal(inputs.worker, 'Identity and origin');
      assert(inputs.missingFields.every(gap => ['identity', 'origin'].includes(gap.type)));
      findings = inputs.barcode === identifiedCode ? [
        finding('country', 'United States', '123456789012 Made in China; distributed in United States'),
        finding('country', 'United States', '123456789012 Made in the USA'),
      ]
        : [finding('productName', 'Example Toy Watch', '012345678905 Example Toy Watch 30 g model TW50', { brand: 'Example', matchedGTIN: null, matchedSize: '30 g', matchedModel: 'TW50' })];
    }
    if (inputs.barcode === foodCode && inputs.gap.type === 'origin') {
      findings = [
        finding('countryOfOrigin', 'United States', '034000002382 Made in the USA'),
        finding('netWeight', 120, '034000002382 shipping weight 120 g', { unit: 'g' }),
        finding('netWeight', 43, '034000002382 net weight 43 g', { unit: 'g' }),
      ];
    }
    if (inputs.barcode === autoCode) {
      findings = [{ value: 'Example Phone Blue 256GB', brand: 'Example', sourceURL: 'https://test-evidence.invalid' }];
    }
    if (provisional && inputs.barcode === unknownCode && inputs.gap.type === 'identity' && !inputs.likelyIdentity) {
      findings = [finding('productName', 'Example Toy Watch', 'Example Toy Watch model TW50',
        { matchedGTIN: null, matchedModel: 'TW50', brand: 'Example',
          ...(unsourced && { quote: '', sourceURL: 'https://test-evidence.invalid' }) })];
    }
    const mirrorSource = 'https://catalog.webstaurantstore.com/documents/specsheets/bottle-example.pdf';
    const primarySource = 'https://www.webstaurantstore.com/documents/specsheets/bottle-example.pdf';
    const factoryPage = 'https://example.invalid/news/modesto-bottling';
    if (inputs.barcode === weightCode) {
      findings = [];
      if (inputs.worker === 'Packaging') {
        findings = [
          finding('material', 'PET', `UPC ${weightCode}. Retail bottle made of PET.`, { component: 'Bottle' }),
          finding('emptyWeight', 45, `UPC ${weightCode}. Empty bottle weighs 45 g.`, {
            sourceURL: primarySource, component: 'Bottle', unit: 'g',
          }),
          finding('emptyWeight', 300, `UPC ${weightCode}. Six empty bottles sold separately. 6 identical empty bottles weigh 300 g combined.`,
            { component: 'Bottle', unit: 'g' }),
          finding('emptyWeight', 80, `UPC ${weightCode}. Item weight: 80 g.`, { component: 'Bottle', unit: 'g' }),
        ];
      }
      if (inputs.worker === 'Factory') {
        findings = [finding('factory', 'Example Modesto plant', 'The Example Modesto plant produces sparkling water.', {
          sourceURL: 'https://example.invalid/', scope: 'exact_item', matchedGTIN: null, city: 'Modesto', country: 'United States',
        })];
      }
    }
    if (inputs.barcode === watchBlueCode && inputs.worker !== 'Product construction') findings = [];
    if (forceMiss && inputs.worker !== 'Identity and origin') findings = [];
    return Response.json({ status: 'completed', id: 'mock-' + randomUUID(),
      output: [inputs.suggestedSearch, inputs.alternateSearch].filter(Boolean).map(query =>
        ({ type: 'web_search_call', action: { query, ...(inputs.barcode === autoCode && { results: [
          { url: sourceURL, title: 'Example Phone 256 GB', description: 'Product UPC 195950626186' },
        ] }), ...(inputs.barcode === weightCode && { results: [
          { url: mirrorSource, title: 'Example packaging spec', description: `UPC ${weightCode}. Empty bottle weighs 45 g.` },
          { url: factoryPage, title: 'Example’s Modesto plant', description: 'The Example plant in Modesto bottles and produces sparkling water.' },
          { url: 'https://example.invalid/headquarters', title: 'Example headquarters', description: 'Example hosts events at its Modesto offices.' },
        ] }), ...(inputs.barcode === unknownCode && inputs.worker === 'Product construction' && { results: [
          { url: sourceURL, title: 'Example Toy Watch | Official product details' },
        ] }), ...(inputs.worker === 'Food label' && { results: [
          { url: sourceURL, title: "Example cookies and creme candy bar | Hershey's", description: 'UPC 034000002382. Ingredients: Sugar, milk, wheat.' },
        ] }) } })),
      output_text: JSON.stringify(findings), usage: checkBudget && inputs.barcode === sparseFoodCode ? undefined
        : { input_tokens: checkBudget && inputs.barcode === foodCode ? 30_000 : 1800,
          output_tokens: checkBudget && inputs.barcode === foodCode ? 500 : 200 }, sources: checkReview && inputs.barcode === soapCode ? [sourceURL, soapReport] : [sourceURL] });
  };
  console.log = () => {};
  await import('./app-server.mjs');
  async function request(url, payload, progress) {
    const req = new EventEmitter();
    req.url = url;
    req.method = payload ? 'POST' : 'GET';
    req.headers = payload ? { 'content-type': 'application/json', ...(progress && { accept: 'application/x-ndjson' }) } : {};
    return new Promise((resolve, reject) => {
      handler(req, { writeHead() {}, write(line) { progress.push(JSON.parse(line).progress); }, end(body) {
        const data = JSON.parse(body);
        resolve(progress ? data.result : data);
      } }).catch(reject);
      if (payload) queueMicrotask(() => {
        req.emit('data', JSON.stringify(payload));
        req.emit('end');
      });
    });
  }
  assert.equal((await request('/api/lookup?code=' + refreshCode)).state, 'not-found');
  assert.equal((await request('/api/lookup?code=' + refreshCode)).productName, 'Recovered catalog result');
  assert.equal((await request('/api/lookup?code=123')).state, 'failed');
  assert.equal((await request('/api/lookup?code=036000291453')).state, 'failed');
  assert.equal((await request('/api/find-sources', { barcode: '123' })).state, 'failed');
  process.stdout.write('PASS catalog miss rechecks on rescan and typed invalid barcodes are blocked\n');
  const scanId = randomUUID();
  const scan = await request('/api/lookup?code=' + identifiedCode + '&scanId=' + scanId);
  assert.equal(scan.researchRequests.used, 0);
  assert.equal(scan.autoIdentityAvailable, false);
  assert.equal(calls.length, 0);
  const fine = code => request('/api/find-sources', { barcode: code, scanId, mode: 'deep' });
  const progress = [];
  const first = await request('/api/find-sources', { barcode: identifiedCode, scanId, mode: 'deep' }, progress);
  assert.equal(progress.length, first.originFallback.researchHistory.length);
  assert.equal(progress[0].worker, 'Packaging');
  if (!forceMiss) assert(progress[0].findings.some(claim => claim.value === 'PET'));
  assert.equal(first.state, 'matched', JSON.stringify(first));
  if (forceMiss) {
    assert.equal(first.researchRequests.used, 3);
    const firstMaterials = calls.find(call => call.worker === 'Packaging');
    await fine(identifiedCode);
    const secondMaterials = calls.filter(call => call.worker === 'Packaging').at(-1);
    assert.notEqual(secondMaterials, firstMaterials);
    assert(![firstMaterials.suggestedSearch, firstMaterials.alternateSearch].includes(secondMaterials.suggestedSearch));
    assert(secondMaterials.previousSearch[0].queries.includes(firstMaterials.alternateSearch));
    process.stdout.write('PASS empty results lead to an untried search and retain executed queries\n');
  } else {
    assert.equal(first.packaging.components[0].shape, 'Bottle');
    assert.equal(first.packaging.components[0].materialKey, 'pet');
    const packagingRequest = first.originFallback.researchHistory.find(entry => entry.worker === 'Packaging');
    const packagingReview = packagingRequest.reviewed;
    assert(packagingReview.some(entry => entry.field === 'shape' && entry.component === 'Bottle' && entry.decision === 'applied'));
    assert(packagingReview.some(entry => entry.value === 'Paper' && entry.decision !== 'applied'));
    assert(packagingReview.some(entry => entry.value === '581' && entry.decision !== 'applied'));
    process.stdout.write('PASS cited packaging can supply its component name and an item weight stays out of empty mass\n');
    assert.equal(first.packaging.components[0].weightG, 19);
    assert.equal(first.packaging.components[0].weightIsEstimate, true);
    assert(packagingRequest.datasetAdded >= 3);
    assert(packagingReview.some(entry =>
      entry.field === 'country' && entry.decision === 'applied'));
    assert(packagingReview.some(entry =>
      entry.field === 'emptyWeight' && entry.value === '500' && entry.decision === 'rejected'));
    assert.equal(first.originFallback.conflict.supplierSize, '1 L');
    assert(packagingReview.some(entry => entry.citationMissing &&
      entry.outcome === 'The finding did not include a full web page URL'));
    assert(!first.packaging.components.some(part => part.component === 'lid'));
    if (process.argv.includes('budget')) {
      assert.equal(first.researchRequests.used, 2);
      assert.equal(calls.length, 2);
      assert.equal(peak, 1);
      const highCost = await fine(foodCode);
      assert.equal(calls.filter(call => call.barcode === foodCode).length, 2);
      assert.equal(highCost.researchRequests.used, 2);
      assert.match(highCost.originFallback.researchNote, /3¢ estimate.*too little room/);
      const unsettled = await fine(sparseFoodCode);
      assert.equal(calls.filter(call => call.barcode === sparseFoodCode).length, 2);
      assert.match(unsettled.originFallback.researchNote, /3¢ estimate.*too little room/);
      assert(unsettled.originFallback.researchHistory.every(request => request.cost.reserved));
      const beforeNextClick = calls.length;
      await fine(identifiedCode);
      assert(calls.length > beforeNextClick);
      assert.equal((await request('/api/ember-ledger')).budget.fineTuneLimitUsd, 0.03);
      process.stdout.write('PASS each click gets 3¢, skips a third worker after expensive or unsettled requests, and earlier spend cannot block the next click\n');
    } else {
      const expectedWorkers = 2;
      assert.equal(first.researchRequests.used, expectedWorkers);
      assert.equal(peak, 1);
      assert(!calls.some(call => call.worker === 'Identity and origin'));
      assert(calls.some(call => call.worker === 'Factory' && call.manufacturingCountry === 'United States'));
      assert.equal(first.originFallback.countryOfOrigin, 'United States');
      assert.match(first.originFallback.countrySource.excerpt, /Made in the USA/);
      assert.equal(first.originFallback.researchHistory.length, expectedWorkers);
      assert.equal(new Set(first.originFallback.researchHistory.map(entry => entry.batchId)).size, 1);
      assert(first.originFallback.researchHistory.every(entry => entry.cost.estimatedUsd > 0));
      const second = await fine(identifiedCode);
      assert(calls.some(call => call.worker === 'Factory' && call.manufacturingCountry === 'United States'));
      assert(second.originFallback.candidates.some(entry => entry.scope === 'brand_facility'));
      assert(second.originFallback.candidates.some(entry => entry.scope === 'product_family'));
      assert(!second.originFallback.candidates.some(entry => entry.name.startsWith('Atlanta')));
      const routes = second.lifecycle?.routes || second.routeDistances;
      assert.match(routes[0].label, /Hershey/);
      assert(routes.some(route => route.label.includes('Modesto') && route.inland.high < routes[0].inland.low));
      assert(second.researchRequests.used - first.researchRequests.used <= 3);
      assert(calls.some(call => call.worker === 'Packaging' &&
        call.citationRecovery?.some(lead => lead.proposedUrl === 'supplier.invalid' && lead.value === 'Polypropylene')));
      const beforeContinuedResearch = calls.length;
      const continued = await fine(identifiedCode);
      assert(continued.researchRequests.used > 4);
      assert(calls.length > beforeContinuedResearch);
      assert(calls.length - beforeContinuedResearch <= 3);
      const total = calls.length;
      const saved = await request('/api/lookup?code=' + identifiedCode + '&scanId=' + randomUUID());
      assert.equal(saved.researchRequests.used, 0);
      assert.equal(saved.packaging.components[0].weightG, 19);
      let unknown = await fine(unknownCode);
      assert.equal(calls.length, total + 1);
      assert.equal(calls.at(-1).worker, 'Identity and origin');
      if (provisional) {
        assert.equal(unknown.state, 'not-found');
        assert.equal(unknown.identityLead.model, unsourced ? undefined : 'TW50');
        assert.equal(Boolean(unknown.identityLead.unverified), unsourced);
        assert.equal(unknown.productName, 'Unknown');
        const reopened = await request('/api/lookup?code=' + unknownCode + '&scanId=' + randomUUID());
        assert.equal(reopened.identityLead.productName, 'Example Toy Watch');
        unknown = await fine(unknownCode);
        assert.match(calls.at(-1).suggestedSearch, unsourced ? /012345678905.*Example Toy Watch/ : /012345678905.*TW50/);
        if (unsourced) assert(calls.at(-1).citationRecovery?.some(lead => lead.value === 'Example Toy Watch'));
        assert.equal(unknown.identityLead, undefined);
      }
      assert.equal(unknown.productName, 'Example Toy Watch');
      assert.equal(unknown.brand, 'Example');
      assert.equal(unknown.size, '30 g');
      assert.equal(calls[total].suggestedSearch, '"012345678905"');
      assert.match(calls[total].alternateSearch, /ISBN/);
      const enriched = await fine(unknownCode);
      assert(enriched.productImpacts.some(part => part.component === 'Case' && part.weightG === 12));
      assert(enriched.productImpacts.some(part => part.component === 'Lens' && part.material === 'Glass' && part.weightG === null));
      assert(enriched.packaging.components.some(part => part.material === 'Paper fiber' &&
        part.evidence.material.scope === 'product_family' && part.weightG === null));
      assert(enriched.packaging.components.some(part => part.material === 'Paperboard' && part.evidenceStatus === 'Documented model'));
      const followUp = calls.slice(total + 1);
      assert(followUp.some(call => call.worker === 'Product construction' &&
        call.productName === 'Example Toy Watch' && call.modelNumber === 'TW50' &&
        call.gap.type === 'construction' && call.suggestedSearch.includes('product environmental report')));
      assert(followUp.some(call => call.worker === 'Packaging'));
      assert(followUp.filter(call => call.worker !== 'Identity and origin').every(call =>
        call.sourceLeads.some(source => source.kind === 'Product identity' &&
          source.url === 'https://test-evidence.invalid/' + unknownCode && source.excerpt.includes(unknownCode))));
      assert(!followUp.some(call => call.worker === 'Factory'));
      const beforeVariant = calls.length;
      const blue = await request('/api/lookup?code=' + watchBlueCode + '&scanId=' + randomUUID());
      assert.equal(calls.length, beforeVariant);
      assert(blue.originFallback.construction.some(part => part.component === 'Lens' && part.provenance === 'reused_product_line'));
      assert(blue.packaging.components.some(part => part.material === 'Paper fiber'));
      assert(!blue.originFallback.construction.some(part => part.component === 'Case' || part.kind === 'productWeight'));
      const pro = await request('/api/lookup?code=' + watchProCode + '&scanId=' + randomUUID());
      assert(!pro.originFallback?.construction?.length);
      assert(!blue.originFallback.construction.some(part => part.value === 'Steel'));
      const modeled = await fine(watchBlueCode);
      const lens = modeled.productImpacts.find(part => part.component === 'Lens');
      assert.equal(lens.weightG, null);
      assert.equal(lens.modeledMass.low, 2);
      assert.equal(lens.modeledMass.high, 3);
      process.stdout.write('PASS non-Apple color variants reuse manufacturer materials, preserve model distinctions and estimate individual part mass\n');
      const ledger = await request('/api/ember-ledger');
      assert(ledger.persistedTrace.every(entry => entry.usage && entry.estimatedUsd > 0));
      process.stdout.write(`PASS ${expectedWorkers} sequential workers on first click, cited findings merge, the same scan can exceed four requests across clicks, unknown item uses identity first\n`);
    }
  }
  if (!process.argv.includes('budget') && !forceMiss) {
    const firstFoodCall = calls.length;
    const food = await fine(foodCode);
    assert.equal(food.ingredients, 'Sugar, milk, wheat');
    const labelReview = food.originFallback.researchHistory.find(request => request.worker === 'Food label').reviewed;
    assert.equal(labelReview.filter(claim => claim.value === 'Sugar, milk, wheat' && claim.decision === 'applied').length, 2);
    assert(labelReview.some(claim => claim.value === 'Cocoa' && claim.decision === 'rejected'));
    assert(food.originFallback.construction.some(part => part.component === 'Product' &&
      part.value === 'Milk' && part.scope === 'product_family'));
    assert.equal(food.size, '43 g', JSON.stringify(food.originFallback.researchHistory.map(r=>[r.worker,r.target,r.reason,r.result])));
    assert.equal(food.capacityEstimate.kind, 'mass');
    assert.equal(food.packaging.components[0].weightG ?? null, null);
    assert.equal(food.ingredientSource, 'https://test-evidence.invalid/' + foodCode);
    const foodCalls = calls.slice(firstFoodCall);
    assert(!foodCalls.some(call => call.worker === 'Product construction'));
    assert.deepEqual(new Set(foodCalls.map(call => call.worker)), new Set(['Identity and origin', 'Packaging', 'Food label']));
    assert(foodCalls.some(call => call.worker === 'Packaging' && call.manufacturingCountry === 'United States'));
    assert.equal(food.researchRequests.used, 3);
    assert.equal(peak, 1);
    assert.equal(new Set(food.originFallback.researchHistory.map(entry => entry.batchId)).size, 1);
    assert(food.originFallback.researchHistory.reduce((sum, entry) => sum + entry.cost.estimatedUsd, 0) < 0.03);
    assert(foodCalls.some(call => call.worker === 'Food label' && call.manufacturingCountry === 'United States'));
    assert.equal(food.originFallback.countryOfOrigin, 'United States');

    const followUpStart = calls.length;
    await fine(foodCode);
    assert(calls.slice(followUpStart).some(call => call.worker === 'Factory'));
    const savedFood = await request('/api/lookup?code=' + foodCode + '&scanId=' + randomUUID());
    assert.equal(savedFood.ingredients, food.ingredients);

    const sparseStart = calls.length;
    const sparseFood = await fine(sparseFoodCode);
    const sparseCalls = calls.slice(sparseStart);
    assert.deepEqual(sparseCalls.map(call => call.worker), ['Identity and origin', 'Packaging', 'Food label']);
    for (const call of sparseCalls.slice(0, 2)) {
      assert.match(call.suggestedSearch, /"198168574331".*Example Spirits.*Ube Cream/);
      assert.match(call.alternateSearch, /Example Spirits.*Ube Cream/);
      assert.equal(call.manufacturingCountry, 'Unknown');
      assert.equal(call.ingredientOrigins, 'Philippines');
    }
    const { originFallback, packaging, routeDistances, capacityEstimate } = sparseFood;
    assert.equal(capacityEstimate.value, '700 mL');
    assert.equal(capacityEstimate.scope, 'product_family');
    assert(sparseCalls.find(call => call.worker === 'Packaging').missingFields.some(field => field.type === 'capacity'));
    assert.equal(originFallback.countryOfOrigin, 'Philippines');
    assert.equal(originFallback.countrySource.scope, 'product_family');
    assert.equal(originFallback.confirmedFactory, 'Unknown');
    assert.equal(packaging.components[0].shape, 'Bottle');
    assert.equal(packaging.components[0].materialKey, 'glass');
    assert.equal(packaging.components[0].evidenceStatus, 'Product-line estimate');
    assert.equal(packaging.components[0].weightG, null);
    assert.equal(packaging.components[0].massEstimate.high, 618);
    assert(packaging.components[0].waste.gray.low > 4);
    const { candidateCountries, reportedCountry, modelRouteDistances } = await import('./public/assets/lifecycle.mjs');
    assert.equal(reportedCountry(originFallback), '');
    assert.deepEqual(candidateCountries(originFallback), ['Philippines', 'Japan', 'Indonesia']);
    assert.deepEqual(new Set(routeDistances.map(route => route.country)), new Set(['Japan', 'Philippines']));
    const knownOrigin = { ...originFallback, countryOfOrigin: 'Japan', countrySource: { scope: 'Package label' } };
    assert.equal(reportedCountry(knownOrigin), 'Japan');
    assert(modelRouteDistances(knownOrigin, 100).every(route => route.country === 'Japan'));
    const manila = routeDistances.find(route => route.port === 'Manila');
    assert(manila.sea.low > 4900 && manila.sea.high > manila.sea.low);
    const reopened = await request('/api/lookup?code=' + sparseFoodCode + '&scanId=' + randomUUID());
    assert.equal(reopened.originFallback.countrySource.scope, 'product_family');
    assert.deepEqual(candidateCountries(reopened.originFallback), ['Philippines', 'Japan', 'Indonesia']);
    assert.deepEqual(new Set(reopened.routeDistances.map(route => route.country)), new Set(['Japan', 'Philippines']));
    assert.equal(reopened.packaging.components[0].modeledMaterial, 'Glass');
    assert.equal(reopened.capacityEstimate.value, '700 mL');
    assert.equal(reopened.packaging.components[0].massEstimate.low, 450);
    process.stdout.write('PASS mock Ember capacity and glass unlock empty weight and disposal on an unprepared scan\n');
  }
  const beforeBattery = calls.length;
  const eightAA = await request('/api/lookup?code=041333825014&scanId=' + randomUUID());
  assert.equal(eightAA.size, '8 AA batteries');
  assert.equal(eightAA.contentsMassEstimate.grams, 192);
  assert(eightAA.originFallback.construction.some(part => /Zinc and manganese dioxide/.test(part.value)));
  assert.equal(eightAA.routeDistances[0].status, 'Assumed U.S. mainland scenario');
  assert(eightAA.routeDistances[0].cargoMass.low > 196 && eightAA.routeDistances[0].cargoMass.high < 200);
  assert(eightAA.packaging.components[0].waste.gray.low > 0);
  const fourAA = await request('/api/lookup?code=041333825021&scanId=' + randomUUID());
  assert.equal(fourAA.contentsMassEstimate.grams, 96);
  assert.equal(fourAA.packaging.components[0].massEstimate, null);
  assert.equal(calls.length, beforeBattery);
  process.stdout.write('PASS eight and four AA cells scale separately; only the eight-card matches the backing reference\n');
  const preLookup = calls.length;
  const titleWeight = await request('/api/lookup?code=' + titleWeightCode + '&scanId=' + randomUUID());
  assert.equal(titleWeight.size, '71 g');
  assert.equal(titleWeight.quantityFromTitle, true);
  assert(titleWeight.lifecycle.production.low > 0);
  assert(titleWeight.lifecycle.packageMass.high < 71);
  const multi = await request('/api/lookup?code=' + multipackCode + '&scanId=' + randomUUID());
  assert.equal(multi.size, 'Unknown');
  assert.equal(calls.length, preLookup);
  process.stdout.write('PASS food title weight feeds calculation with separate packaging and rejects ambiguous multipack weights\n');
  const ube = await request('/api/lookup?code=' + ubeCode + '&scanId=' + randomUUID());
  assert.equal(calls.length, preLookup);
  assert.equal(ube.originFallback.countrySource.provenance, 'reference');
  assert.equal(ube.capacityEstimate.value, '700 mL');
  const [ubeBottle] = ube.packaging.components;
  assert.equal(ubeBottle.materialKey, 'glass');
  assert.equal(ubeBottle.weightG, null);
  assert.deepEqual([ubeBottle.massEstimate.low, ubeBottle.massEstimate.high], [450, 618]);
  assert.match(ubeBottle.recyclingPath, /glass.*blue cart/i);
  assert.equal(ubeBottle.waste.gray.low, 450 * 10 / 907.18474);
  assert.equal(ube.routeDistances[0].port, 'Manila');
  const { estimatePackaging, packagingPersistence } = await import('./public/assets/packaging-impact.mjs');
  const plasticBottle = estimatePackaging({ component: 'bottle', shape: 'bottle', material: 'PET' }, '2 L');
  assert.equal(plasticBottle.massEstimate.low, 42.5);
  assert.equal(plasticBottle.waste.gray.low, 42.5 * 2050 / 907.18474);
  assert.match(packagingPersistence(ube, 'Litter (conditional)').headline, /sharp fragments/);
  assert.match(packagingPersistence({ packaging: { components: [plasticBottle] } }, 'Litter (conditional)').stages, /microplastics/);
  process.stdout.write('PASS distinct glass and PET mass, disposal factors and litter guidance\n');
  const { partialFreightRoutes } = await import('./public/assets/lifecycle.mjs');
  const jar = estimatePackaging({ component: 'jar', shape: 'jar', material: 'glass' }, '510 g', { productName: 'Strawberry preserves' });
  const preserves = { size: '510 g', originFallback: {countryOfOrigin: 'United States', countrySource: {scope: 'exact_item', url: 'https://test-evidence.invalid/preserves'}} };
  const jarRoute = partialFreightRoutes(preserves, [jar])[0];
  assert.deepEqual(jarRoute.cargoMass, { low: 735, high: 780 });
  assert.deepEqual(partialFreightRoutes({ ...preserves, retailPackWeightG: 800 }, [jar])[0].cargoMass, { low: 800, high: 800 });
  assert(jarRoute.low > partialFreightRoutes(preserves, [])[0].low);
  const nearBottle = estimatePackaging({component: 'body', shape: 'bottle', material: 'PET'}, '550 ml', { productName: 'Still water' });
  assert.equal(nearBottle.massEstimate.low, 8.3);
  assert.match(nearBottle.massEstimate.basis, /500 mL.*550 mL/);
  process.stdout.write('PASS jar freight includes contents plus tare, packed weight takes precedence, nearby water bottles use beverage evidence\n');
  const cookies = await request('/api/lookup?code=034000002399&scanId=' + randomUUID());
  assert.equal(calls.length, preLookup);
  assert.equal(cookies.originFallback.countryOfOrigin, 'United States');
  assert.match(cookies.routeDistances[0].label, /West Hershey/);
  assert.equal(cookies.routeDistances[0].itemMassG > 43, true);
  assert(cookies.routeDistances[0].low > 0 && cookies.routeDistances[0].high >= cookies.routeDistances[0].low);
  assert.equal(cookies.lifecycle, null);
  const wrapper = cookies.packaging.components[0];
  assert.equal(wrapper.weightG ?? null, null);
  assert.equal(wrapper.massEstimate.modeled, true);
  assert(wrapper.waste.gray.low > 0 && wrapper.waste.gray.high > wrapper.waste.gray.low);
  assert.equal(wrapper.waste.recycling, undefined);
  assert(wrapper.materialAssumption.includes('Polypropylene'));
  const { modelLifecycle, lifecycleTotal, partialFootprint } = await import('./public/assets/lifecycle.mjs');
  const single = modelLifecycle({ productName: 'Coca-Cola', size: '330 mL' });
  const bottle = { productName: 'Coca-Cola', size: '2 L' };
  const allBottleParts = modelLifecycle(bottle);
  const withoutLid = modelLifecycle(bottle, [], ['pack:lid']);
  assert(!withoutLid.parts.some(part => part.role === 'lid'));
  assert(withoutLid.packing.high < allBottleParts.packing.high);
  assert(withoutLid.disposal.gray.high < allBottleParts.disposal.gray.high);
  assert.equal(withoutLid.production.high, allBottleParts.production.high);
  for (const size of ['330 mL × 6', '6 x 330 mL']) {
    const pack = modelLifecycle({ productName: 'Coca-Cola', size });
    assert.equal(pack.count, 6);
    assert(Math.abs(pack.production.low - single.production.low * 6) < 1e-9);
    assert.equal(pack.packageMass.low, single.packageMass.low * 6);
    assert(Math.abs(pack.disposal.gray.low - single.disposal.gray.low * 6) < 1e-9);
    assert(Math.abs(pack.routes[0].low - single.routes[0].low * 6) < 1e-9);
    assert.match(pack.packing.basis, /Outer pack/);
  }
  const documentedPack = modelLifecycle({ productName: 'Coca-Cola', size: '6 x 330 mL' }, [
    { component: 'Can', shape: 'Can', material: 'Aluminum',
      weightEvidence: [{ grams: 90, scope: 'exact_item', retailPackCount: 6, url: 'https://example.invalid/pack' }] },
    { component: 'Outer box', shape: 'Box', material: 'Paperboard', weightG: 400 },
  ]);
  assert.equal(documentedPack.packageMass.low, 90);
  assert.equal(documentedPack.packageMass.high, 90);
  assert.equal(modelLifecycle({ productName: 'Coca-Cola', size: '330 mL per can (pack size unavailable)' }), null);
  const peru = modelLifecycle({ productName: 'Bottled water', size: '500 mL',
    originFallback: { countryOfOrigin: 'Peru', countrySource: { url: 'https://example.invalid/peru', scope: 'exact_item' } } });
  assert.equal(peru.routes.length, 0);
  assert(peru.packing.low > 0);
  assert.equal(lifecycleTotal(peru, 0).low, peru.production.low + peru.packing.low);
  process.stdout.write('PASS multipack production, packaging, freight and disposal scale, and unmodeled freight preserves the other stages\n');
  const { modelProductComponents } = await import('./public/assets/product-impact.mjs');
  const durableParts = [
    { kind: 'productMaterial', component: 'Shell', value: 'Nylon' },
    { kind: 'productMaterial', component: 'Enclosure', value: 'Aluminum' },
    { kind: 'productMaterial', component: 'enclosure', value: 'aluminum' },
    { kind: 'productMaterial', component: 'Mount', value: 'ABS' },
  ];
  const { factor, climate } = modelProductComponents([durableParts[0]])[0];
  assert.equal(factor.rate, 6.4);
  assert.equal(climate, null);
  assert.equal(partialFootprint({ productImpacts: modelProductComponents(durableParts) }), null);
  const productImpacts = modelProductComponents([
    ...durableParts,
    { kind: 'productWeight', component: 'Shell', weightG: 25, scope: 'exact_item' },
    { kind: 'productWeight', component: 'Shell', weightG: 50, scope: 'similar_component', material: 'Nylon' },
    { kind: 'productWeight', component: 'Enclosure', weightG: 10, scope: 'similar_component', material: 'Aluminum' },
    { kind: 'productWeight', component: 'Enclosure', weightG: 12, scope: 'similar_component', material: 'Aluminum' },
  ]);
  const freight = { low: 25, high: 30, itemMassG: 50 };
  const durableSubtotal = partialFootprint({ productImpacts }, freight);
  assert.equal(durableSubtotal.stages[0].label, 'Make the modeled product materials');
  assert.equal(durableSubtotal.stages[1].label, 'Ship the item to Oʻahu');
  assert(Math.abs(durableSubtotal.low - (25 * 6.4 + 10 * 7.48 * 1e6 / 907184.74 + 25)) < 1e-9);
  assert(Math.abs(durableSubtotal.high - (25 * 6.4 + 12 * 7.48 * 1e6 / 907184.74 + 30)) < 1e-9);
  process.stdout.write('PASS durable subtotal includes all weighted materials and freight, skips missing masses and avoids double counting\n');
  const graySubtotal = partialFootprint(cookies, cookies.routeDistances[0], 'gray');
  const oceanSubtotal = partialFootprint(cookies, cookies.routeDistances[0], undefined);
  assert.equal(graySubtotal.stages.length, 3);
  assert.equal(oceanSubtotal.stages.length, 2);
  assert.equal(graySubtotal.high, oceanSubtotal.high + wrapper.waste.gray.high);
  assert(graySubtotal.low > cookies.routeDistances[0].low);
  if (!process.argv.includes('budget')) process.stdout.write(`PASS subtotal of known stages: ${graySubtotal.low.toFixed(1)}–${graySubtotal.high.toFixed(1)} g CO₂e\n`);
  if (!process.argv.includes('budget')) process.stdout.write(`PASS Cookies ’n’ Creme freight scenario: ${cookies.routeDistances[0].low.toFixed(1)}–${cookies.routeDistances[0].high.toFixed(1)} g CO₂e\n`);
  if (process.argv.length === 2) {
    const query = code => '/api/lookup?code=' + code + '&scanId=' + randomUUID();
    const start = calls.length;
    const candidate = await request(query(autoCode));
    assert.equal(candidate.autoIdentityAvailable, true);
    assert.equal(candidate.budget.fineTuneLimitUsd, 0.03);
    assert.equal(calls.length, start);
    const resolveIdentity = (barcode, scanId = randomUUID()) =>
      request('/api/find-sources', { barcode, scanId, mode: 'auto' });
    const [found, duplicate] = await Promise.all([
      resolveIdentity(autoCode, candidate.scanId),
      resolveIdentity('0' + autoCode),
    ]);
    assert.equal(calls.length, start + 1);
    assert.equal(found.productName, 'Example Phone Blue 256GB');
    assert.equal(found.source, 'https://test-evidence.invalid/' + autoCode);
    assert.equal(duplicate.productName, found.productName);
    assert.equal(found.researchRequests.used, 0);
    assert.equal((await request(query(autoCode))).autoIdentityAvailable, false);
    await resolveIdentity(identifiedCode);
    assert.equal(calls.length, start + 1);
    await resolveIdentity(nextUnknownCode);
    assert.equal(calls.length, start + 2);
    process.stdout.write('PASS one automatic identity request per barcode, with no duplicate requests or cumulative cutoff\n');
  }
  if (checkReconciliation) {
    const statePath = process.env.EMBER_STATE_PATH;
    const state = JSON.parse(readFileSync(statePath, 'utf8'));
    state.products['product:00' + weightCode] = { merged: {
      countryOfOrigin: 'United States', confirmedFactory: 'Unknown', candidates: [],
      searchState: 'found', sourcesChecked: [], retailComponents: [{
        component: 'Bottle', shape: 'Bottle', weightG: 50, evidence: {
          weightG: { url: 'https://example.invalid/older-bottle-spec', scope: 'exact_item' },
        },
      }],
    } };
    writeFileSync(statePath, JSON.stringify(state));
    const reconciled = await fine(weightCode);
    const bottle = reconciled.packaging.components[0];
    assert.equal(bottle.weightG, null);
    assert.equal(bottle.massEstimate.low, 45);
    assert.equal(bottle.massEstimate.high, 50);
    assert.equal(bottle.massEstimate.modeled, true);
    assert(bottle.massEstimate.sources.includes('https://catalog.webstaurantstore.com/documents/specsheets/bottle-example.pdf'));
    assert(bottle.massEstimate.sources.includes('https://example.invalid/older-bottle-spec'));
    assert(bottle.weightEvidence.some(reading => reading.grams === 50 && /300 g for 6/.test(reading.basis || '')));
    assert(!bottle.weightEvidence.some(reading => [80, 300].includes(reading.grams)));
    const factory = reconciled.originFallback.candidates.find(site => site.name === 'Example Modesto plant');
    assert.equal(factory?.sourceUrl, 'https://example.invalid/news/modesto-bottling');
    assert.equal(factory?.scope, 'brand_facility');
    assert.equal(reconciled.originFallback.confirmedFactory, 'Unknown');
    const part = modelProductComponents([
      { kind: 'productMaterial', component: 'Shell', value: 'Nylon' },
      { kind: 'productWeight', component: 'Shell', weightG: 40, scope: 'exact_model', url: 'https://example.invalid/first' },
      { kind: 'productWeight', component: 'Shell', weightG: 50, scope: 'exact_model', url: 'https://example.invalid/second' },
      { kind: 'productWeight', component: 'Shell', weightG: 80, scope: 'similar_component', material: 'Nylon' },
    ])[0];
    assert.deepEqual(part.climate.range, { low: 256, high: 320 });
    assert.equal(part.modeledMass.sources.length, 2);
    process.stdout.write('PASS report mirror and publisher article recovered, conflicting weights remain sourced ranges\n');
  }
  const callCount = calls.length;
  const kleenex = await request('/api/lookup?code=036000542899&scanId=' + randomUUID());
  assert.equal(kleenex.state, 'matched');
  assert.equal(kleenex.productName, 'Kleenex Soothing Lotion Facial Tissues');
  assert.equal(kleenex.originFallback.countryOfOrigin, 'United States');
  assert.equal(kleenex.identitySource, 'manufacturer_spec');
  assert.equal(kleenex.retailPackWeightG, 580.6);
  const { modelRouteDistances, scenarioFootprint, footprintQuantity, plausibleOriginCountries } = await import('./public/assets/lifecycle.mjs');
  const factoryReview = {
    field: 'factory', decision: 'lead', value: 'Kimberly-Clark Owensboro plant',
    outcome: 'The production quote did not match the identified product family',
    url: 'https://www.kentuckyliving.com/energy/kimberly-clarks-world-class-brands',
  };
  const reviewedOrigin = { ...kleenex.originFallback, researchHistory: [{ reviewed: [
    factoryReview,
    { ...factoryReview, value: 'Los Angeles', outcome: 'The quote did not tie the plant to manufacturing' },
    { ...factoryReview, value: 'Chattanooga', url: 'https://example.invalid/' },
  ] }] };
  const routes = modelRouteDistances(reviewedOrigin, kleenex.retailPackWeightG, kleenex.retailPackWeightSource);
  assert.equal(routes[0].reviewOnly, undefined);
  assert.equal(routes.filter(route => route.reviewOnly).length, 1);
  assert.equal(routes[1].city, 'Owensboro');
  assert.equal(routes[1].source, factoryReview.url);
  assert.equal(routes[1].factory, true);
  assert.deepEqual(plausibleOriginCountries({}, routes), ['United States']);
  assert.deepEqual(plausibleOriginCountries({}, [routes[0]]), []);
  assert.deepEqual(plausibleOriginCountries({ latestResearch: { reviewed: [factoryReview] } }), ['United States']);
  assert.equal(routes[1].massSource, kleenex.retailPackWeightSource);
  assert(routes[1].low > 0 && routes[1].high > routes[1].low);
  const foreignFactory = { ...factoryReview, value: 'Example Mannheim plant' };
  const overseas = modelRouteDistances({
    ...kleenex.originFallback, latestResearch: { reviewed: [foreignFactory] },
  }, 200);
  assert.equal(overseas[0].country, 'United States');
  assert.deepEqual(overseas.slice(1).map(route => [route.city, route.country, route.reviewOnly]),
    [['Mannheim', 'Germany', true]]);
  assert(overseas[1].high > 0);
  assert.equal(footprintQuantity('500 ml (1.05 pt)').contentsMass, 500);
  assert.equal(footprintQuantity('500 ml (2.05 pt)'), null);
  const fiji = modelLifecycle({
    productName: 'Fiji', brand: 'Fiji', size: '500 ml (1.05 pt)', ingredients: 'Mineral Water.',
    originFallback: { countryOfOrigin: 'Fiji, Viti Levu, Yaqara', countrySource: { url: 'https://example.test/product' },
      latestResearch: { reviewed: [{ ...factoryReview, value: 'FIJI Water Yaqara Plant' }] } },
  }, [{ component: 'bottle', shape: 'bottle', material: 'recycled polyethylene terephthalate' }]);
  assert.equal(fiji?.production.label, 'Bottled water proxy');
  assert(fiji.routes.some(route => route.port === 'Lautoka' && route.country === 'Fiji' && route.high > 0));
  assert(fiji.routes.some(route => route.city === 'Yaqara' && route.reviewOnly));
  const soap = footprintQuantity('2 × 3.75 oz');
  assert.equal(soap.count, 2);
  assert(Math.abs(soap.contentsMass - 212.62) < 0.01);
  const originLead = { ...factoryReview, field: 'countryOfOrigin', value: 'USA', originStatement: true,
    outcome: 'Manufacturing country needs an explicit statement about the item or named product line' };
  const soapRoutes = modelRouteDistances({ latestResearch: {
    reviewed: [originLead, { ...originLead, value: 'France', originStatement: false }],
  } }, soap.contentsMass);
  assert.deepEqual(soapRoutes.map(route => [route.country, route.reviewOnly]), [['United States', true]]);
  const stages = [{ key: 'freight', estimate: soapRoutes[0] }, { key: 'packing', estimate: { low: 10, high: 20 } }];
  assert.equal(scenarioFootprint(stages, [], 2).high, scenarioFootprint(stages).high / 2);
  assert.equal(scenarioFootprint(stages, ['freight']).high, 20);
  assert.equal(scenarioFootprint(stages, ['freight', 'packing']), null);
  assert.deepEqual(kleenex.originFallback.construction.map(({ component, kind, scope }) => ({
    component, kind, scope,
  })), [
    { component: 'Tissue sheets', kind: 'productMaterial', scope: 'product_family' },
    { component: 'Tissue lotion', kind: 'productMaterial', scope: 'product_family' },
  ]);
  assert(kleenex.originFallback.construction.every(part => part.url.startsWith('https://www.kleenex.com/')));
  assert.equal(kleenex.packaging.components[0].shape, 'Box');
  const cartons = kleenex.packaging.components[0];
  assert.equal(cartons.modeledMaterial, 'Folding paperboard');
  assert.equal(cartons.massEstimate.modeled, true);
  assert(Math.abs(cartons.massEstimate.low - 61.6) < 1e-9);
  assert(Math.abs(cartons.massEstimate.high - 104.72) < 1e-9);
  assert.match(cartons.wasteBasis, /mixed-paper/);
  assert(cartons.waste.gray.high > cartons.waste.gray.low);
  const generic = { shape: 'Box', component: 'Box', material: 'Unknown' };
  const otherBrand = { productName: 'Example cube facial tissues' };
  const other = estimatePackaging(generic, '2 boxes × 60 tissues', otherBrand);
  assert(Math.abs(other.massEstimate.low * 2 - cartons.massEstimate.low) < 1e-9);
  assert.equal(estimatePackaging({ ...generic, weightG: 90 }, kleenex.size, kleenex).massEstimate.low, 90);
  assert.equal(estimatePackaging({ ...generic, material: 'Plastic' }, kleenex.size, kleenex).massEstimate, null);
  assert.equal(estimatePackaging(generic, '60 tissues', otherBrand).massEstimate, null);
  assert.equal(kleenex.originFallback.countrySource.provenance, 'reference');
  assert.match(kleenex.source, /54289.*pdf$/);
  assert.equal(kleenex.autoIdentityAvailable, false);
  assert.equal(calls.length, callCount);
  process.stdout.write('PASS Kleenex retail UPC and cited product-line composition resolve without Ember\n');
  const nest = await request('/api/lookup?code=193575007922&scanId=' + randomUUID());
  assert.equal(calls.length, callCount);
  assert.equal(nest.state, 'matched');
  assert.equal(nest.manufacturerReport.deviceWeightG, 206);
  assert.equal(nest.manufacturerReport.lifecycleKg, 20);
  assert.equal(nest.productImpacts.length, 5);
  assert.equal(nest.productImpacts.reduce((total, part) => total + part.weightG, 0), 206);
  assert(nest.packaging.components.every(part => part.material === 'Recycled greyboard' && part.weightG == null));
  assert(!nest.lifecycle);
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  const syntax = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: script });
  assert.equal(syntax.status, 0, syntax.stderr.toString());
  if (checkReview) {
    const identifiedSoap = await fine(soapCode);
    assert.equal(identifiedSoap.productName, 'Example Sensitive Beauty Bar 2 Bars 3.75 oz');
    const researchedSoap = await fine(soapCode);
    assert(calls.some(call => call.barcode === soapCode && call.worker === 'Packaging' && call.size === '2 × 3.75 oz'));
    assert(researchedSoap.packaging.components.some(part => part.weightG === 18 &&
      part.weightEvidence.some(weight => weight.retailPackCount === 2)));
    assert.equal(researchedSoap.manufacturerReport?.lifecycleKg, 1.5);
    assert.equal(researchedSoap.manufacturerReport.years, 1);
    assert.equal(researchedSoap.manufacturerReport.source, soapReport + '#page=2');
    assert.deepEqual(researchedSoap.manufacturerReport.covers, ['manufacturing', 'transportation', 'use', 'end_of_life']);
    const reportReview = researchedSoap.originFallback.researchHistory.flatMap(entry => entry.reviewed || []);
    assert(reportReview.some(entry => entry.field === 'lifecycleTotal' && entry.value === '99' && entry.decision !== 'applied'));
    const reopenedSoap = await request('/api/lookup?code=' + soapCode + '&scanId=' + randomUUID());
    assert.deepEqual(reopenedSoap.manufacturerReport, researchedSoap.manufacturerReport);
    const researchedTissues = await fine(tissueCode);
    assert(researchedTissues.originFallback.construction.some(part => part.value === 'Plant fibers' && part.scope === 'product_family'));
    const nanjing = researchedTissues.routeDistances.find(route => route.label === 'Kimberly-Clark Nanjing plant');
    assert.equal(nanjing?.country, 'China');
    assert.equal(nanjing?.port, 'Shanghai');
    assert.equal(nanjing?.reviewOnly, true);
    assert.equal(researchedTissues.routeDistances[0].country, 'United States');
    process.stdout.write('PASS title multipack weights scale, lifecycle report persists, family material applies, and overseas factory remains optional\n');
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
