// Angebote stöbern: GET /api/lists/:id/offers
//
// Query: q (Suchtext), chain (Ketten-Slug), all=1 (auch Normalpreise statt nur Angebote),
//        sort=discount|price|name, offset, limit (max. 100), radius (km)
//
// Holt alle aktuellen Angebote rund um den Standort der Liste beim Preis-Importer und behält nur
// Ketten, die wirklich einen Markt im Umkreis haben (Aldi-Preise gelten z. B. kettenweit).

import { createStoreFinder, DEFAULT_RADIUS_KM, MAX_RADIUS_KM } from '../stores/index.js';
import { KNOWN_CHAINS } from '../stores/chains.js';
import { browsePricesInDb, createPricesDbReader } from '../compare/localPrices.js';

const CHAIN_NAMES = Object.fromEntries(KNOWN_CHAINS.map((c) => [c.key, c.name]));
const PAGE_MAX = 100;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/** Fragt den Importer (interner Dienst) nach allen Angeboten im Umkreis. */
export function createImporterBrowse(baseUrl, fetchImpl = fetch) {
  return async function browseOffers({ near, radiusKm, q = null, onlyOffers = true }) {
    const res = await fetchImpl(`${baseUrl}/offers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ near, radiusKm, q, onlyOffers, limit: 5000 }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`importer responded ${res.status}`);
    return (await res.json()).prices ?? [];
  };
}

export function chainName(key) {
  if (!key) return null;
  return CHAIN_NAMES[key] ?? key.charAt(0).toUpperCase() + key.slice(1).replace(/-/g, ' ');
}

export function formatQuantity(q) {
  if (!q || q.value == null) return null;
  const n = (v) => Number(v.toFixed(2)).toLocaleString('de-DE');
  if (q.unit === 'g') return q.value >= 1000 ? `${n(q.value / 1000)} kg` : `${n(q.value)} g`;
  if (q.unit === 'ml') return q.value >= 1000 ? `${n(q.value / 1000)} l` : `${n(q.value)} ml`;
  if (q.unit === 'stk') return `${n(q.value)} Stück`;
  return `${n(q.value)} ${q.unit ?? ''}`.trim();
}

function discountPercent(p) {
  if (!p.regularPriceCents || p.regularPriceCents <= p.priceCents) return null;
  return Math.round((1 - p.priceCents / p.regularPriceCents) * 100);
}

/**
 * Reine Aufbereitung (testbar ohne HTTP).
 * @param {Array} prices  Ergebnis von browseOffers (Importer)
 * @param {Array|null} stores  Märkte im Umkreis (OpenStreetMap) oder null, wenn die Marktsuche ausgefallen ist
 */
export function buildOffers(prices, stores, { chain = null, sort = 'discount', offset = 0, limit = 40 } = {}) {
  const nearestByChain = new Map();
  const byOsmId = new Map();
  for (const s of stores ?? []) {
    if (s.osmId) byOsmId.set(s.osmId, s);
    if (!s.chain) continue;
    const prev = nearestByChain.get(s.chain);
    if (!prev || (s.distanceKm ?? Infinity) < (prev.distanceKm ?? Infinity)) nearestByChain.set(s.chain, s);
  }

  const offers = [];
  for (const p of prices) {
    if (!p?.product?.name || !Number.isFinite(p.priceCents)) continue;
    const local = p.store?.osmId ? byOsmId.get(p.store.osmId) : null;
    const nearest = nearestByChain.get(p.chain) ?? null;
    // Kettenweite Preise nur, wenn die Kette hier einen Markt hat. Ohne Marktliste (Ausfall) alles zeigen.
    if (stores && !local && !nearest) continue;
    let store;
    if (local) {
      store = { name: local.name ?? p.store.name ?? null, address: local.address ?? null, distanceKm: local.distanceKm ?? null, allBranches: false };
    } else if (p.store) {
      const address = [p.store.street, p.store.city].filter(Boolean).join(', ') || null;
      store = { name: p.store.name ?? null, address, distanceKm: p.store.distanceKm ?? null, allBranches: false };
    } else {
      store = { name: nearest?.name ?? null, address: nearest?.address ?? null, distanceKm: nearest?.distanceKm ?? null, allBranches: true };
    }
    offers.push({
      id: String(p.priceId),
      name: p.product.name,
      brand: p.product.brand ?? null,
      quantity: formatQuantity(p.product.quantity),
      chain: p.chain,
      chainName: chainName(p.chain),
      store,
      priceCents: p.priceCents,
      regularPriceCents: p.regularPriceCents && p.regularPriceCents > p.priceCents ? p.regularPriceCents : null,
      discountPercent: discountPercent(p),
      unitPriceCents: p.unitPriceCents ?? null,
      unit: p.unit ?? null,
      isOffer: !!p.isOffer,
      validTo: p.validTo ?? null,
      source: p.source,
      observedAt: p.observedAt,
    });
  }

  // Facetten vor dem Ketten-Filter, damit die Chips alle Ketten zeigen.
  const counts = new Map();
  for (const o of offers) counts.set(o.chain, (counts.get(o.chain) ?? 0) + 1);
  const chains = [...counts.entries()]
    .map(([key, count]) => ({ key, name: chainName(key), count, distanceKm: nearestByChain.get(key)?.distanceKm ?? null }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'de'));

  let list = chain ? offers.filter((o) => o.chain === chain) : offers;
  const byName = (a, b) => a.name.localeCompare(b.name, 'de') || a.priceCents - b.priceCents;
  const sorters = {
    discount: (a, b) =>
      (b.discountPercent ?? -1) - (a.discountPercent ?? -1) || Number(b.isOffer) - Number(a.isOffer) || a.priceCents - b.priceCents || byName(a, b),
    price: (a, b) => a.priceCents - b.priceCents || byName(a, b),
    name: byName,
  };
  list = [...list].sort(sorters[sort] ?? sorters.discount);

  const start = Math.max(0, offset);
  return {
    offers: list.slice(start, start + limit),
    total: list.length,
    offset: start,
    hasMore: start + limit < list.length,
    chains,
  };
}

export async function offersRoutes(app, { fetchStores, browseOffers, pricesDbPath = null } = {}) {
  const { db, requireUser, requireMember } = app;
  const findStoresNearby = createStoreFinder({ db, ...(fetchStores ? { fetchStores } : {}) });
  const browse = browseOffers ?? createImporterBrowse(process.env.IMPORTER_URL || 'http://importer:8081');
  const pricesDb = createPricesDbReader(pricesDbPath);

  // Importer nicht erreichbar (z. B. Server-Container in einem anderen Docker-Netz, "ENOTFOUND importer"):
  // dann dieselbe Abfrage direkt auf der gemeinsamen prices.db (nur lesend).
  async function getPrices(opts, log) {
    try {
      return await browse(opts);
    } catch (err) {
      const pdb = pricesDb();
      if (!pdb) {
        log.error(err, 'Angebote laden fehlgeschlagen, prices.db nicht vorhanden');
        throw httpError(502, 'Angebote gerade nicht erreichbar. Läuft der Dienst „importer“ im Dockge-Stack? Bitte später nochmal versuchen.');
      }
      log.warn({ err: err.message }, 'Importer nicht erreichbar, lese Angebote direkt aus prices.db');
      try {
        return browsePricesInDb(pdb, { near: opts.near, radiusKm: opts.radiusKm, text: opts.q, onlyOffers: opts.onlyOffers, limit: 5000 });
      } catch (dbErr) {
        log.error(dbErr, 'Angebote aus prices.db fehlgeschlagen');
        throw httpError(502, 'Angebote gerade nicht erreichbar, bitte später nochmal versuchen');
      }
    }
  }

  app.get('/api/lists/:id/offers', async (req) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    if (list.location_lat == null || list.location_lng == null) throw httpError(409, 'Die Liste hat noch keinen Standort');
    const query = req.query ?? {};

    const radiusKm = query.radius ? Number(query.radius) : DEFAULT_RADIUS_KM;
    if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > MAX_RADIUS_KM) throw httpError(400, 'Radius ungültig');
    const offset = query.offset ? Number(query.offset) : 0;
    const limit = query.limit ? Number(query.limit) : 40;
    if (!Number.isInteger(offset) || offset < 0) throw httpError(400, 'offset ungültig');
    if (!Number.isInteger(limit) || limit < 1 || limit > PAGE_MAX) throw httpError(400, 'limit ungültig');
    const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
    const chain = typeof query.chain === 'string' && query.chain ? query.chain : null;
    const sort = ['discount', 'price', 'name'].includes(query.sort) ? query.sort : 'discount';
    const onlyOffers = query.all !== '1' && query.all !== 'true';
    const near = { lat: list.location_lat, lng: list.location_lng };

    // Marktsuche darf ausfallen: dann zeigen wir die Angebote trotzdem, nur ohne Markt-Abgleich.
    // Märkte und Preise sind unabhängig und werden gleichzeitig geholt.
    const [found, prices] = await Promise.all([
      findStoresNearby({ ...near, radiusKm }).catch((err) => {
        req.log.warn(err, 'Marktsuche für Angebote fehlgeschlagen');
        return null;
      }),
      getPrices({ near, radiusKm, q: q || null, onlyOffers }, req.log),
    ]);

    return {
      ...buildOffers(Array.isArray(prices) ? prices : [], found?.stores ?? null, { chain, sort, offset, limit }),
      onlyOffers,
      radiusKm,
      storesTotal: found ? found.stores.length : null,
      storesStale: found ? !!found.stale : true,
      attribution: '© OpenStreetMap-Mitwirkende (ODbL) · Preise u. a. von Open Prices / Open Food Facts (ODbL)',
    };
  });
}
