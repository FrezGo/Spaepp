// ALDI SÜD: the public product API behind aldi-sued.de. Unofficial, may change at any time.
// ALDI SÜD uses the same price in all stores, so prices are stored chain-wide (store_id NULL).
import { euroToCents, parseQuantity } from '../normalize.js';

export const SOURCE = 'scraper:aldi-sued';
export const CHAIN = 'aldi-sued';
const BASE = process.env.ALDI_SUED_URL || 'https://api.aldi-sued.de';

export async function importAldiSued({ store, terms, fetchImpl = fetch, servicePoint = process.env.ALDI_SUED_SERVICE_POINT || 'B384', perTerm = 30, delayMs = 1500, log = () => {} }) {
  let imported = 0;
  let failed = 0;
  const day = new Date().toISOString().slice(0, 10);
  const seen = new Set();
  for (const term of terms) {
    const url = new URL('/v3/product-search', BASE);
    url.search = new URLSearchParams({
      currency: 'EUR',
      serviceType: 'walk-in',
      servicePoint,
      q: term,
      limit: String(perTerm),
      offset: '0',
      sort: 'relevance',
    }).toString();
    let body;
    try {
      const res = await fetchImpl(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      body = await res.json();
    } catch (e) {
      failed++;
      log(`aldi-sued: Suche "${term}" fehlgeschlagen: ${e.message}`);
      continue;
    }
    store.transaction(() => {
      for (const p of body.data ?? []) {
        if (!p.sku || seen.has(p.sku)) continue;
        const priceCents = centsFromAldi(p.price?.amountRelevant ?? p.price?.amount);
        if (priceCents == null) continue;
        seen.add(p.sku);
        const qty = parseQuantity(p.sellingSize ? `${p.sellingSize} ${p.quantityUnit ?? ''}` : null);
        const productId = store.upsertProduct({
          sourceKey: `aldi-sued:${p.sku}`,
          name: p.name,
          brand: p.brandName || null,
          quantityValue: qty.value,
          quantityUnit: qty.unit,
        });
        const regular = centsFromAldi(p.price?.wasPrice ?? p.price?.strikePrice);
        store.addPrice({
          productId,
          storeId: null,
          chain: CHAIN,
          priceCents,
          regularPriceCents: regular && regular > priceCents ? regular : null,
          unitPriceCents: centsFromAldi(p.price?.comparison),
          unit: p.price?.comparisonDisplay ?? null,
          isOffer: !!(regular && regular > priceCents),
          source: SOURCE,
          sourceRef: `${p.sku}:${day}`,
        });
        imported++;
      }
    });
    if (delayMs) await sleep(delayMs);
  }
  if (failed && failed === terms.length) throw new Error(`Alle ${failed} Aldi-Suchen fehlgeschlagen (API geändert oder gesperrt?)`);
  return { imported, message: failed ? `${failed} von ${terms.length} Suchen fehlgeschlagen` : null };
}

// The API reports cents as integers; tolerate euro strings too.
function centsFromAldi(v) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isInteger(v) ? v : Math.round(v * 100);
  return euroToCents(v);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
