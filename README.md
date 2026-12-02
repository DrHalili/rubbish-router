# Rubbish Router

Scan a product to see where it may have come from, what its packaging is made of, and how disposal on Oʻahu changes its estimated footprint. Start with a barcode photo, a PDF with a readable barcode, or a typed UPC or EAN. Choose a disposal scenario to see what changes for one retail unit.

## What this demonstrates

- **Environmental usefulness.** See climate impact in grams of CO₂e and in an equivalent driving distance where the data supports it. Compare Oʻahu recycling, gray-cart trash, and conditional ocean litter. The app distinguishes glass fragments from plastic that can break into microplastics. The map shows a sourced or modeled origin and a plausible route, with estimates identified in the evidence meter.
- **Best Frontier Build.** Muse Ember turns scattered product pages, labels, and specifications into cited fields that can change a calculation. For example, a product-line source can supply an estimated bottle capacity and material. The calculator selects a comparable empty bottle, then applies the relevant material and disposal factors. The research report shows what Ember was asked, what it returned, and which findings the app used.
- **Scale the Real World.** A catalog match uses local decoding, a catalog lookup, and fixed calculators with **zero Ember requests**. When live research is enabled, an unidentified barcode can trigger one automatic identity search per barcode. Fine-tune spends model and search budget on other missing evidence. The app can run up to three independent workers per click, independent of the automatic identity search. Fine-tune can run again on the same scan. Saved evidence carries forward when the same barcode is reopened. These are observable design properties. Cost and evidence yield at larger volumes require a benchmark across unseen products.

Oʻahu supplies a concrete shipping destination and a real residential sorting program. Applying the workflow elsewhere would require local route, collection, and treatment data. The app models scenarios for supported products and materials. Coverage varies with public evidence, and missing stages are excluded from partial totals.

## Run the local demo

With Node.js installed, run this from the folder containing `server.mjs`.

```sh
node server.mjs
```

Open [Rubbish Router locally](http://127.0.0.1:3000/). Leave the launcher running. It restarts the local server when server modules change. Refresh the page for updated assets.

- **Try a demo** loads the saved Pringles example without an API key. Use it to inspect how case packaging is separated from the empty retail tube.
- **Type `198168574324`** to see Ube Cream with saved, cited product-line evidence, including an illustrative Manila-to-Oʻahu route and a 700 mL glass-bottle estimate. This example uses a catalog lookup and local references.
- **Type `049000050141`** to compare a 2 L plastic-bottle scenario. Try different disposal choices to see the calculation update.
- **Drop `pringles.jpg`** to exercise the photo decoder. A single decoded barcode starts the lookup. Multiple decoded codes display a choice.

Regular barcode lookup can contact Open Food Facts. The app serves the scanner locally using ZXing WASM. JPEG, PNG, and other browser-supported formats decode in the browser. HEIC, HEIF, TIFF, and PDFs convert locally when needed. Uploads are limited to 24 MB and PDFs to the first 10 pages. On macOS, PDF rendering uses PDFKit. Other platforms need Poppler's `pdftoppm`. For HEIC support, make `heif-convert` available or set `HEIF_CONVERT_PATH`. macOS also tries its system image decoder.

The original catalog-only CLI remains available with `node lookup.mjs 038000845253`.

## Follow the code

| Stage | Where to look |
| --- | --- |
| Decode a barcode, show the evidence, and change the disposal scenario | [index.html](index.html) and [product-code.mjs](public/assets/product-code.mjs) |
| Look up the item, prioritize missing fields, dispatch Ember workers, and merge cited findings | [app-server.mjs](app-server.mjs), starting at `lookupBarcode`, `sourceFallback`, and `callEmberSearch` |
| Reserve and record estimated token and web-search charges, enforce limits, and save evidence | [research-state.mjs](research-state.mjs) |
| Estimate packaging weight, material value, climate impact, and local sorting | [packaging-impact.mjs](public/assets/packaging-impact.mjs) |
| Calculate production, packaging, route, and disposal scenarios | [lifecycle.mjs](public/assets/lifecycle.mjs) |

When sources support more than one production location, each is kept as an option. A sourced country can start an estimated route at an assumed shipping hub. Countries outside the route model remain in the evidence trail.

The server distinguishes net contents, empty retail packaging, and case packaging. It runs the calculations in code after checking sources. Exact evidence can update a product-line estimate without discarding other accepted fields.

## Try Ember research and verify spend

Live Ember research is opt-in. With `MUSE_API_KEY` already exported, start the local server with Ember enabled.

```sh
EMBER_ENABLED=1 node server.mjs
```

Scan an item. If the catalog cannot identify the barcode, the app tries one automatic Ember identity lookup. Click **Fine-tune with Ember** for additional research. Look in **Muse Ember research report** for the query, citations, findings, and estimated cost. Inspect the highlighted evidence and the previous estimate to see whether anything changed. Fine-tune uses the saved product trail when you continue researching the same scan. Each Fine-tune click has a 3¢ estimated budget. It starts up to two workers and checks the remaining budget using their returned usage before a third worker can run.

The local [Ember ledger](http://127.0.0.1:3000/api/ember-ledger) records request IDs, prompt traces, tokens, and estimated charges. The app ledger covers this app. Use [Meta Usage](https://dev.meta.ai/usage) for actual billed usage, including any Muse Code activity. Keep the ignored `.rubbish-router-state.json` and API key out of the public repository. Share a reviewed trace for the submission.

In the development workspace, run the offline research smoke test from this directory with `node ember-workers-smoke.mjs`. It uses simulated responses to verify evidence merge, weight separation, alternate search after a miss, and recalculation. Add `budget` to verify spending cutoff behavior. These tests establish how the app handles a response. The live trace is the evidence for web retrieval and billed usage.

## Data sources

- [Open Food Facts](https://world.openfoodfacts.org/) for public product and packaging records. [ODbL terms](https://opendatacommons.org/licenses/odbl/).
- [Natural Earth v5.1.2 country boundaries](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_admin_0_countries.geojson) for the local basemap. [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/).
- [EPA 2025 GHG Emission Factors Hub, Table 9](https://www.epa.gov/climateleadership/ghg-emission-factors-hub) for national material- and treatment-specific waste factors. [EPA WARM v16](https://www.epa.gov/warm) for supported packaging production factors.
- [Honolulu sorting instructions](https://www.honolulu.gov/env/ref/blue-green-gray-sorting/) and [local waste pathways](https://www.honolulu.gov/env/ref/what-happens-to-waste/) for Oʻahu collection and H-POWER context. National emissions factors are modeled proxies for local treatment.
- [NOAA marine debris](https://marinedebris.noaa.gov/) for material persistence and conditional leakage context. The app does not assign an individual item a probability of reaching the Great Pacific Garbage Patch.

Built for the [Meta Muse Ember Hackathon](https://cerebralvalley.ai/e/muse-ember-hackathon). Prize descriptions are from the participant guide.
