import { mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { validGtin } from './public/assets/product-code.mjs';

// Meta Model API Standard pricing, in nanodollars. Search is billed by query.
const SEARCH_QUERY = 2_500_000;
const FINE_TUNE_LIMIT = 100_000_000;
const inputRate = (tokens) => tokens > 200_000 ? 300 : 100;
const outputRate = (tokens) => tokens > 200_000 ? 1500 : 500;
function reservationCost(toolLimit, outputLimit, inputBytes = 0) {
  const estimatedInput = Math.max(40_000, inputBytes + 32_000);
  return estimatedInput * inputRate(estimatedInput) +
    outputLimit * outputRate(estimatedInput) + 2 * toolLimit * SEARCH_QUERY;
}
const RESEARCH_PASS_REPORT_LENGTH = 4;
export const productRequestsUsed = (product) =>
  (product?.attempts?.auto || 0) + (product?.attempts?.deep || 0);

const validCount = n => Number.isSafeInteger(n) && n >= 0;
const emptyState = () => ({ version: 1, spend: {}, products: {} });

export function openResearchState(path) {
  function read() {
    try {
      const data = JSON.parse(readFileSync(path, 'utf8'));
      if (data.version !== 1 || !data.spend || !data.products ||
          !Object.values(data.spend).every(entry => validCount(entry.charged))) throw new Error('Invalid research state');
      return data;
    } catch (error) {
      if (error.code === 'ENOENT') return emptyState();
      throw error;
    }
  }

  function write(update) {
    const lock = path + '.lock';
    mkdirSync(lock);
    try {
      const state = read();
      const result = update(state);
      const pending = path + '.tmp';
      writeFileSync(pending, JSON.stringify(state), { mode: 0o600 });
      renameSync(pending, path);
      return result;
    } finally {
      rmdirSync(lock);
    }
  }

  const sum = state => Object.values(state.spend).reduce((total, entry) => total + entry.charged, 0);

  return {
    forgetProduct(gtin) {
      if (!validGtin(gtin)) throw new Error('Invalid barcode');
      const canonical = gtin.padStart(14, '0');
      write(state => {
        for (const key of Object.keys(state.products)) {
          if (key.split(':').at(-1).padStart(14, '0') === canonical) delete state.products[key];
        }
        for (const entry of Object.values(state.spend)) {
          if (entry.barcode?.padStart(14, '0') === canonical) delete entry.prompt;
        }
      });
    },
    product(key) {
      try { return read().products[key] || null; }
      catch { return null; }
    },
    productTrail(gtin) {
      try {
        const { products } = read();
        const saved = products[`product:${gtin}`];
        if (saved?.merged) return [saved];
        return Object.entries(products)
          .filter(([key]) => key === gtin || (key.startsWith('scan:') && key.endsWith(`:${gtin}`)))
          .map(([, record]) => record)
          .filter(record => record.merged);
      } catch { return []; }
    },
    otherProducts(gtin) {
      try {
        return Object.entries(read().products)
          .filter(([key, record]) => key.startsWith('product:') && key !== `product:${gtin}` && record.merged)
          .map(([, record]) => record);
      } catch { return []; }
    },
    canAutoIdentify(gtin) {
      try { return !read().products[`product:${gtin}`]?.autoIdentityReserved; }
      catch { return false; }
    },
    reserve({ barcode, gtin, key, mode, batchId, toolLimit, outputLimit, inputBytes, prompt }) {
      // Allow for tool context and conservative query counts. Reservations survive
      // interrupted requests, and incomplete billing data keeps the reservation.
      const charged = reservationCost(toolLimit, outputLimit, inputBytes);
      try {
        return write(state => {
          const product = state.products[key] || (state.products[key] = {});
          const used = product.attempts || (product.attempts = { auto: 0, deep: 0 });
          const automatic = mode === 'auto';
          if (!automatic && mode !== 'deep') return { reason: 'Use the fine-tune button to start research' };
          if (automatic && !gtin) return { reason: 'Automatic identity lookup needs a valid product barcode' };
          const trailKey = `product:${gtin}`;
          if (automatic && state.products[trailKey]?.autoIdentityReserved) {
            return { reason: 'Automatic identity lookup already attempted for this barcode' };
          }
          if (!automatic) {
            if (!batchId) return { reason: 'Fine-tune click could not be identified.' };
            const reservedForClick = Object.values(state.spend).reduce((total, entry) =>
              total + (entry.batchId === batchId ? entry.charged : 0), 0);
            if (reservedForClick + charged > FINE_TUNE_LIMIT) {
              return { reason: 'The 10¢ estimate for this Fine-tune click leaves too little room for another worker.' };
            }
          }
          const id = randomUUID();
          if (automatic) (state.products[trailKey] ||= {}).autoIdentityReserved = true;
          else used.deep++;
          state.spend[id] = { barcode, researchKey: key, mode, batchId, charged, toolLimit, prompt,
            pass: automatic ? 0 : productRequestsUsed(product), reservedAt: new Date().toISOString() };
          return { id };
        });
      } catch {
        return { reason: 'Local spend ledger unavailable. Paid research is paused.' };
      }
    },
    settle(id, response) {
      const usage = response?.usage;
      try {
        write(state => {
          const entry = state.spend[id];
          if (!entry || !validCount(usage?.input_tokens) || !validCount(usage?.output_tokens)) return;
          const input = usage.input_tokens;
          const cached = usage.input_tokens_details?.cached_tokens;
          const discounted = validCount(cached) && cached <= input ? cached : 0;
          const observedSearch = Array.isArray(response.output)
            ? response.output.filter(x => x.type === 'web_search_call').reduce((n, x) => n + Math.max(1, x.action?.queries?.length || 0), 0)
            : 0;
          const estimatedQueries = Math.max(entry.toolLimit, observedSearch);
          entry.charged = (input - discounted) * inputRate(input) + discounted * (inputRate(input) / 25) +
            usage.output_tokens * outputRate(input) + estimatedQueries * SEARCH_QUERY;
          entry.requestId = response.id || response.request_id || null;
          entry.usage = usage;
          entry.estimatedQueries = estimatedQueries;
        });
      } catch {
        // The durable reservation remains charged if settlement cannot be stored.
      }
    },
    requestCost(reservationId) {
      if (!reservationId) return null;
      try {
        const entry = read().spend[reservationId];
        return entry ? { estimatedUsd: entry.charged / 1e9, reserved: !entry.usage } : null;
      } catch { return null; }
    },
    save(key, gtin, merged, catalog, attemptedGaps, evaluations) {
      try {
        return write(state => {
          const scan = state.products[key] || (state.products[key] = {});
          scan.attemptedGaps = attemptedGaps;
          const productKey = `product:${gtin}`;
          const product = state.products[productKey] || (state.products[productKey] = {});
          product.merged = merged;
          if (catalog) product.catalog = catalog;
          for (const { reservationId, datasetAdded } of evaluations) {
            const entry = state.spend[reservationId];
            if (entry && validCount(datasetAdded)) entry.datasetAdded = datasetAdded;
          }
          return true;
        });
      } catch { return false; }
    },
    improvementByPass() {
      try {
        const rows = Array.from({ length: RESEARCH_PASS_REPORT_LENGTH }, (_, index) => ({
          pass: index + 1, completed: 0, improved: 0, details: 0, probability: null,
        }));
        for (const entry of Object.values(read().spend)) {
          const row = rows[entry.pass - 1];
          if (!row || !validCount(entry.datasetAdded)) continue;
          row.completed++;
          row.improved += Number(entry.datasetAdded > 0);
          row.details += entry.datasetAdded;
        }
        return rows.map(row => ({ ...row, probability: row.completed ? (row.improved + 1) / (row.completed + 2) : null }));
      } catch { return []; }
    },
    budget(scannedGtin) {
      try {
        let state = read();
        if (scannedGtin && validGtin(scannedGtin)) {
          const key = 'product:' + scannedGtin.padStart(14, '0');
          if (!state.products[key]) state = write(current => {
            current.products[key] ||= {};
            return current;
          });
        }
        const barcodes = [
          ...Object.keys(state.products).map(key => key.split(':').at(-1)),
          ...Object.values(state.spend).map(entry => entry.barcode),
        ];
        const scannedProducts = new Set(barcodes.filter(code => typeof code === 'string' && validGtin(code))
          .map(code => code.padStart(14, '0'))).size;
        return { estimatedUsd: sum(state) / 1e9, scannedProducts, fineTuneLimitUsd: FINE_TUNE_LIMIT / 1e9, available: true };
      } catch { return { estimatedUsd: null, fineTuneLimitUsd: FINE_TUNE_LIMIT / 1e9, available: false }; }
    },
    trace() {
      try {
        return Object.entries(read().spend).map(([reservationId, { charged, ...entry }]) =>
          ({ reservationId, ...entry, estimatedUsd: charged / 1e9 }));
      } catch { return []; }
    },
  };
}
