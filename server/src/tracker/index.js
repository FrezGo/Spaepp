// Preis-Tracker für einzelne Produkte, zuerst: ein Kasten Paulaner Spezi (20 × 0,5 l).
//
//   GET  /api/tracker/:productId[?listId=…]   bester Preis jetzt, Preise je Markt, Verlauf
//   POST /api/tracker/:productId/prices       Preis aus dem Laden melden (geht an den Importer)
//
// Der Standort kommt von einer Einkaufsliste (jede Liste hat genau einen). Ohne listId nimmt
// der Server die zuletzt geänderte Liste des Nutzers, die einen Standort hat.
//
// Gelesen wird direkt aus prices.db (nur lesend), nicht über den Importer-Dienst: Der Verlauf
// braucht alle alten Beobachtungen, und so hängt der Tracker nicht am Docker-Netzwerk.
// Aldi/REWE legen pro Tag eine eigene Zeile an, Open Prices und eigene Meldungen sowieso,
// dadurch steckt der Verlauf schon in prices.db.

import { createStoreFinder, DEFAULT_RADIUS_KM } from '../stores/index.js';
import { distanceKm } from '../stores/overpass.js';
import { createPricesDbReader, storesFromDb } from '../compare/localPrices.js';
import { chainName } from '../offers/index.js';

export const HISTORY_DAYS = 180;
const CURRENT_MAX_AGE_DAYS = 60;

export const TRACKED_PRODUCTS = {
  'paulaner-spezi': {
    id: 'paulaner-spezi',
    name: 'Paulaner Spezi',
    size: 'Kasten 20 × 0,5 l',
    // Name, unter dem gemeldete Preise in prices.db landen, und Suchbegriff für den Importer
    productName: 'Paulaner Spezi Kasten 20 x 0,5 l',
    quantity: '20 x 0,5 l',
    searchTokens: ['paulaner', 'spezi'],
    // Varianten, die nicht zählen (anderer Preis, anderes Produkt)
    excludeTokens: ['zero', 'light', 'zuckerfrei', 'sirup', 'eis'],
    // Ein Kasten hat 6–12,5 l (20 × 0,5 l = 10 l, 24 × 0,33 l = 7,9 l, 12 × 1 l)
    crateMl: [6000, 12500],
    // Plausibler Kastenpreis ohne Pfand; alles außerhalb ist eine Einzelflasche oder ein Tippfehler
    priceCents: [500, 4000],
  },
};

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

const UMLAUTS = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
function normName(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => UMLAUTS[c])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** "20 x 0,5 l" im Produktnamen -> Gesamtmenge in ml, sonst null. */
function multipackMl(name) {
  const m = String(name ?? '').toLowerCase().replace(/,/g, '.').match(/(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(ml|cl|l)\b/);
  if (!m) return null;
  const per = Number(m[2]) * { ml: 1, cl: 10, l: 1000 }[m[3]];
  return Number(m[1]) * per;
}

/** Ist diese Zeile aus prices.db ein ganzer Kasten des Produkts? */
export function isCrate(product, row) {
  const words = ` ${normName(row.product_name)} `;
  if (!product.searchTokens.every((t) => words.includes(` ${t}`))) return false;
  if (product.excludeTokens.some((t) => words.includes(` ${t} `))) return false;
  const [minP, maxP] = product.priceCents;
  if (!(row.price_cents >= minP && row.price_cents <= maxP)) return false;
  if (/ (kasten|kiste) /.test(words)) return true;
  const [minMl, maxMl] = product.crateMl;
  const ml = row.quantity_unit === 'ml' && row.quantity_value ? row.quantity_value : multipackMl(row.product_name);
  return ml != null && ml >= minMl && ml <= maxMl;
}

/** Alle Beobachtungen des Produkts in prices.db aus den letzten `days` Tagen. */
function readObservations(pdb, product, days) {
  const where = ["p.observed_at >= datetime('now', ?)"];
  const args = [`-${days} days`];
  for (const t of product.searchTokens) {
    where.push("(' ' || pr.name_norm || ' ') LIKE ?");
    args.push(`% ${t}%`);
  }
  return pdb
    .prepare(
      `SELECT p.id, p.product_id, p.store_id, p.chain, p.price_cents, p.regular_price_cents, p.is_offer, p.valid_to,
              p.source, p.observed_at, pr.name AS product_name, pr.quantity_value, pr.quantity_unit,
              s.external_id, s.osm_id, s.name AS store_name, s.street, s.postcode, s.city, s.lat, s.lon
       FROM prices p
       JOIN products pr ON pr.id = p.product_id
       LEFT JOIN stores s ON s.id = p.store_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.observed_at DESC, p.id DESC
       LIMIT 20000`,
    )
    .all(...args)
    .filter((r) => isCrate(product, r));
}

const round1 = (n) => Math.round(n * 10) / 10;

const DAY_MS = 86_400_000;
// So lange gilt eine Beobachtung als aktueller Preis des Markts, wenn niemand einen neueren meldet.
const CARRY_DAYS = 30;

/**
 * Verlauf des besten Preises im Umkreis: Für jeden Tag gilt je Markt der zuletzt beobachtete Preis
 * (höchstens CARRY_DAYS alt, abgelaufene Angebote zählen nicht mehr), davon der günstigste.
 * Zurück kommen nur die Tage, an denen sich der beste Preis ändert (Treppenlinie in der App).
 */
export function bestPriceHistory(local, now, days) {
  const byStore = new Map();
  for (const x of local) {
    const list = byStore.get(x.where.key) ?? [];
    list.push(x.r);
    byStore.set(x.where.key, list);
  }
  for (const list of byStore.values()) list.sort((a, b) => a.observed_at.localeCompare(b.observed_at) || a.id - b.id);

  const firstObs = Math.min(...local.map((x) => Date.parse(x.r.observed_at.slice(0, 10))));
  const todayMs = Date.parse(now.toISOString().slice(0, 10));
  const startMs = Math.max(firstObs, todayMs - days * DAY_MS);
  const out = [];
  for (let t = startMs; t <= todayMs; t += DAY_MS) {
    const day = new Date(t).toISOString().slice(0, 10);
    const oldest = new Date(t - CARRY_DAYS * DAY_MS).toISOString().slice(0, 10);
    let best = null;
    for (const list of byStore.values()) {
      // Neueste noch gültige Beobachtung dieses Markts an diesem Tag
      let pick = null;
      for (let i = list.length - 1; i >= 0; i--) {
        const r = list[i];
        const d = r.observed_at.slice(0, 10);
        if (d > day) continue;
        if (d < oldest) break;
        if (r.valid_to && r.valid_to < day) continue;
        pick = r;
        break;
      }
      if (pick && (!best || pick.price_cents < best.price_cents)) best = pick;
    }
    if (!best) continue;
    const prev = out.at(-1);
    if (prev && prev.priceCents === best.price_cents && prev.chain === best.chain && prev.isOffer === !!best.is_offer) continue;
    out.push({ date: day, priceCents: best.price_cents, chain: best.chain, chainName: chainName(best.chain), isOffer: !!best.is_offer });
  }
  return out;
}

/** Durchschnitt über die Tage (ein Preis, der 3 Wochen galt, zählt mehr als einer für 1 Tag). */
function timeWeightedAverage(history, now) {
  const todayMs = Date.parse(now.toISOString().slice(0, 10));
  let sum = 0;
  let weight = 0;
  history.forEach((p, i) => {
    const next = i + 1 < history.length ? Date.parse(history[i + 1].date) : todayMs + DAY_MS;
    const w = Math.max(1, Math.round((next - Date.parse(p.date)) / DAY_MS));
    sum += p.priceCents * w;
    weight += w;
  });
  return Math.round(sum / weight);
}

/**
 * Reine Auswertung (testbar ohne HTTP).
 * @param rows   Zeilen aus readObservations (neueste zuerst)
 * @param stores Märkte im Umkreis oder null, wenn die Marktsuche ausgefallen ist
 */
export function buildTracker(rows, { near, radiusKm, stores, now = new Date(), days = HISTORY_DAYS }) {
  const nearestByChain = new Map();
  const byOsmId = new Map();
  for (const s of stores ?? []) {
    if (s.osmId) byOsmId.set(s.osmId, s);
    if (!s.chain) continue;
    const prev = nearestByChain.get(s.chain);
    if (!prev || (s.distanceKm ?? Infinity) < (prev.distanceKm ?? Infinity)) nearestByChain.set(s.chain, s);
  }

  // Nur Preise aus dem Umkreis: Märkte mit Koordinaten nach Entfernung, kettenweite Preise
  // (Aldi u. a.) nur, wenn die Kette hier einen Markt hat.
  const local = [];
  for (const r of rows) {
    const chainWide = r.store_id == null || r.external_id === '*';
    let where;
    if (!chainWide && r.lat != null && r.lon != null) {
      const d = distanceKm(near.lat, near.lng, r.lat, r.lon);
      if (d > radiusKm) continue;
      const osm = r.osm_id ? byOsmId.get(r.osm_id) : null;
      const address = osm?.address ?? ([r.street, [r.postcode, r.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || null);
      where = { key: `store:${r.store_id}`, name: osm?.name ?? r.store_name ?? chainName(r.chain), address, distanceKm: round1(d), allBranches: false };
    } else {
      const nearest = nearestByChain.get(r.chain);
      if (stores && !nearest) continue;
      if (!chainWide && !stores) continue; // Markt ohne Koordinaten und ohne Marktliste: Lage unklar
      where = chainWide
        ? { key: `chain:${r.chain}`, name: nearest?.name ?? chainName(r.chain), address: nearest?.address ?? null, distanceKm: nearest?.distanceKm ?? null, allBranches: true }
        : { key: `store:${r.store_id}`, name: r.store_name ?? chainName(r.chain), address: nearest?.address ?? null, distanceKm: nearest?.distanceKm ?? null, allBranches: false };
    }
    local.push({ r, where });
  }

  // Aktuell: je Markt (oder Kette) die neueste gültige Beobachtung; am selben Tag gewinnt ein Angebot.
  const today = now.toISOString().slice(0, 10);
  const maxAge = new Date(now.getTime() - CURRENT_MAX_AGE_DAYS * 86_400_000).toISOString();
  const latest = new Map();
  for (const x of local) {
    const { r } = x;
    if (r.observed_at < maxAge) continue;
    if (r.valid_to && r.valid_to < today) continue;
    const prev = latest.get(x.where.key);
    if (!prev || (r.observed_at.slice(0, 10) === prev.r.observed_at.slice(0, 10) && r.is_offer && !prev.r.is_offer && r.price_cents < prev.r.price_cents)) {
      latest.set(x.where.key, x);
    }
  }
  const current = [...latest.values()]
    .map(({ r, where }) => ({
      id: String(r.id),
      chain: r.chain,
      chainName: chainName(r.chain),
      store: { name: where.name, address: where.address, distanceKm: where.distanceKm, allBranches: where.allBranches },
      productName: r.product_name,
      priceCents: r.price_cents,
      regularPriceCents: r.regular_price_cents && r.regular_price_cents > r.price_cents ? r.regular_price_cents : null,
      isOffer: !!r.is_offer,
      validTo: r.valid_to ?? null,
      source: r.source,
      observedAt: r.observed_at,
    }))
    .sort((a, b) => a.priceCents - b.priceCents || (a.store.distanceKm ?? 99) - (b.store.distanceKm ?? 99));

  const history = bestPriceHistory(local, now, days);

  let stats = null;
  if (history.length) {
    const lowest = history.reduce((m, p) => (p.priceCents < m.priceCents ? p : m));
    const highest = history.reduce((m, p) => (p.priceCents > m.priceCents ? p : m));
    stats = {
      lowestCents: lowest.priceCents,
      lowestDate: lowest.date,
      lowestChainName: lowest.chainName,
      highestCents: highest.priceCents,
      averageCents: timeWeightedAverage(history, now),
      observations: local.length,
    };
  }

  return { best: current[0] ?? null, current, history, stats, historyDays: days };
}

/** Schickt eine Preis-Meldung an den Importer (der besitzt prices.db). */
export function createImporterReport(baseUrl, fetchImpl = fetch) {
  return async function reportPrice(body) {
    const res = await fetchImpl(`${baseUrl}/prices`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`importer responded ${res.status}`);
    return res.json();
  };
}

export async function trackerRoutes(app, { fetchStores, pricesDbPath = null, reportPrice } = {}) {
  const { db, requireUser, requireMember } = app;
  const findStoresNearby = createStoreFinder({ db, ...(fetchStores ? { fetchStores } : {}) });
  const pricesDb = createPricesDbReader(pricesDbPath);
  const report = reportPrice ?? createImporterReport(process.env.IMPORTER_URL || 'http://importer:8081');

  function productOr404(id) {
    const product = TRACKED_PRODUCTS[id];
    if (!product) throw httpError(404, 'Diesen Tracker gibt es nicht');
    return product;
  }

  function listsWithLocation(userId) {
    return db
      .prepare(
        `SELECT l.id, l.name, l.location_label, l.location_lat, l.location_lng FROM lists l
         JOIN list_members m ON m.list_id = l.id AND m.user_id = ?
         WHERE l.location_lat IS NOT NULL AND l.location_lng IS NOT NULL
         ORDER BY l.updated_at DESC`,
      )
      .all(userId);
  }

  function pickList(userId, listId) {
    if (listId) {
      const list = requireMember(listId, userId);
      if (list.location_lat == null || list.location_lng == null) throw httpError(409, 'Die Liste hat noch keinen Standort');
      return list;
    }
    const list = listsWithLocation(userId)[0];
    if (!list) throw httpError(409, 'Leg zuerst eine Liste mit Standort an, dann sucht Späpp dort nach dem besten Preis.');
    return list;
  }

  async function nearbyStores(near, radiusKm, log) {
    try {
      return await findStoresNearby({ ...near, radiusKm });
    } catch (err) {
      log.warn({ err: err.message }, 'Marktsuche für Tracker fehlgeschlagen');
      try {
        const pdb = pricesDb();
        const stores = pdb ? storesFromDb(pdb, { ...near, radiusKm }) : [];
        if (stores.length) return { stores, stale: true };
      } catch {
        // egal, dann ohne Marktliste
      }
      return null;
    }
  }

  app.get('/api/tracker/:productId', async (req) => {
    const user = requireUser(req);
    const product = productOr404(req.params.productId);
    const list = pickList(user.id, typeof req.query?.listId === 'string' ? req.query.listId : null);
    const near = { lat: list.location_lat, lng: list.location_lng };
    const radiusKm = DEFAULT_RADIUS_KM;

    const found = await nearbyStores(near, radiusKm, req.log);
    let rows = [];
    const pdb = pricesDb();
    if (pdb) {
      try {
        rows = readObservations(pdb, product, HISTORY_DAYS);
      } catch (err) {
        req.log.error(err, 'Tracker: prices.db nicht lesbar');
        throw httpError(502, 'Preisdaten gerade nicht lesbar, bitte später nochmal versuchen');
      }
    }

    return {
      product: { id: product.id, name: product.name, size: product.size },
      list: { id: list.id, name: list.name, locationLabel: list.location_label ?? null },
      lists: listsWithLocation(user.id).map((l) => ({ id: l.id, name: l.name, locationLabel: l.location_label ?? null })),
      radiusKm,
      ...buildTracker(rows, { near, radiusKm, stores: found?.stores ?? null }),
      stores: (found?.stores ?? []).slice(0, 30).map((s) => ({ osmId: s.osmId, name: s.name, chain: s.chain, chainName: s.chainName, address: s.address, distanceKm: s.distanceKm })),
      storesStale: found ? !!found.stale : true,
      pricesAvailable: !!pdb,
      attribution: '© OpenStreetMap-Mitwirkende (ODbL) · Preise u. a. von Open Prices / Open Food Facts (ODbL)',
    };
  });

  app.post('/api/tracker/:productId/prices', async (req, reply) => {
    const user = requireUser(req);
    const product = productOr404(req.params.productId);
    const b = req.body ?? {};
    const list = pickList(user.id, typeof b.listId === 'string' ? b.listId : null);
    const priceCents = Number(b.priceCents);
    const [minP, maxP] = product.priceCents;
    if (!Number.isInteger(priceCents) || priceCents < minP || priceCents > maxP) {
      throw httpError(400, `Bitte den Kastenpreis ohne Pfand angeben (zwischen ${minP / 100} und ${maxP / 100} €)`);
    }

    let store = null;
    if (typeof b.storeOsmId === 'string' && b.storeOsmId) {
      const found = await nearbyStores({ lat: list.location_lat, lng: list.location_lng }, DEFAULT_RADIUS_KM, req.log);
      store = found?.stores.find((s) => s.osmId === b.storeOsmId) ?? null;
      if (!store) throw httpError(400, 'Markt nicht im Umkreis gefunden');
    }
    const storeName = store ? store.name : typeof b.storeName === 'string' ? b.storeName.trim().slice(0, 80) : '';
    if (!storeName) throw httpError(400, 'Bitte einen Markt wählen oder eintragen');

    try {
      await report({
        productName: product.productName,
        quantity: product.quantity,
        brand: 'Paulaner',
        chain: store?.chain ?? storeName,
        storeName,
        storeOsmId: store?.osmId ?? null,
        // Freitext-Märkte (z. B. Getränkemarkt) bekommen den Listen-Standort, damit sie im Umkreis zählen
        storeLat: store?.lat ?? list.location_lat,
        storeLng: store?.lng ?? list.location_lng,
        priceCents,
        isOffer: !!b.isOffer,
        userId: user.id,
      });
    } catch (err) {
      req.log.error(err, 'Preis-Meldung an Importer fehlgeschlagen');
      throw httpError(502, 'Preis konnte gerade nicht gespeichert werden. Läuft der Dienst „importer“ im Dockge-Stack?');
    }
    reply.code(201);
    return { ok: true };
  });
}
