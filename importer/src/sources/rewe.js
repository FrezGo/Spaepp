// REWE: prices per market from the REWE online shop. Unofficial and EXPERIMENTAL:
// REWE protects its shop against bots, so this may be blocked. Off unless REWE_MARKETS is set.
import { euroToCents, parseQuantity } from '../normalize.js';

export const SOURCE = 'scraper:rewe';
export const CHAIN = 'rewe';
const BASE = process.env.REWE_URL || 'https://shop.rewe.de';

// markets: [{ id: '1940130', name?, lat?, lon? }]
export async function importRewe({ store, terms, markets, fetchImpl = fetch, perTerm = 30, delayMs = 3000, log = () => {} }) {
  let imported = 0;
  let failed = 0;
  let attempts = 0;
  const day = new Date().toISOString().slice(0, 10);
  for (const market of markets) {
    const storeId = store.upsertStore({ chain: CHAIN, externalId: market.id, name: market.name ?? `REWE ${market.id}`, lat: market.lat ?? null, lon: market.lon ?? null });
    for (const term of terms) {
      attempts++;
      const url = new URL('/api/products', BASE);
      url.search = new URLSearchParams({ search: term, objectsPerPage: String(perTerm), page: '1', market: market.id, serviceTypes: 'PICKUP' }).toString();
      let body;
      try {
        const res = await fetchImpl(url, {
          headers: {
            Accept: 'application/vnd.rewe.productlist+json, application/json',
            'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36',
            Cookie: `marketsCookie=${encodeURIComponent(JSON.stringify({ online: { wwIdent: market.id }, stationary: { wwIdent: market.id } }))}`,
          },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        body = await res.json();
      } catch (e) {
        failed++;
        log(`rewe: Markt ${market.id}, Suche "${term}" fehlgeschlagen: ${e.message}`);
        continue;
      }
      store.transaction(() => {
        for (const p of body?._embedded?.products ?? []) {
          const article = p._embedded?.articles?.[0];
          const pricing = article?._embedded?.listing?.pricing ?? {};
          const priceCents = typeof pricing.currentRetailPrice === 'number' ? pricing.currentRetailPrice : euroToCents(pricing.price);
          if (!p.productName || priceCents == null) continue;
          const ean = article?.gtin ?? null;
          const qty = parseQuantity(pricing.grammage ?? p.grammage);
          const productId = store.upsertProduct({
            ean,
            sourceKey: ean ? null : `rewe:${p.id}`,
            name: p.productName,
            brand: p.brand?.name ?? null,
            quantityValue: qty.value,
            quantityUnit: qty.unit,
          });
          const regular = typeof pricing.regularPrice === 'number' ? pricing.regularPrice : null;
          store.addPrice({
            productId,
            storeId,
            chain: CHAIN,
            priceCents,
            regularPriceCents: regular && regular > priceCents ? regular : null,
            unitPriceCents: typeof pricing.basePrice === 'number' ? pricing.basePrice : null,
            unit: pricing.baseUnit ? Object.keys(pricing.baseUnit)[0] ?? null : null,
            isOffer: !!(regular && regular > priceCents) || !!pricing.discount,
            validTo: pricing.discount?.validTo ? String(pricing.discount.validTo).slice(0, 10) : null,
            source: SOURCE,
            sourceRef: `${market.id}:${p.id}:${day}`,
          });
          imported++;
        }
      });
      if (delayMs) await sleep(delayMs);
    }
  }
  if (attempts && failed === attempts) throw new Error(`Alle ${failed} REWE-Abfragen fehlgeschlagen (vermutlich Bot-Schutz)`);
  return { imported, message: failed ? `${failed} von ${attempts} Abfragen fehlgeschlagen` : null };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
