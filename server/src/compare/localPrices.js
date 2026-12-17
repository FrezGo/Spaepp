// Ersatzweg für die Preisabfrage: liest die Preise direkt aus prices.db (nur lesend),
// wenn der Importer-Dienst über das Docker-Netzwerk nicht erreichbar ist.
//
// Das passiert z. B., wenn der Server-Container in ein anderes Netzwerk gehängt wurde
// (etwa das des cloudflared-Tunnels) und "importer" deshalb nicht mehr auflöst, oder wenn
// der Importer gerade neu startet. Die Datei liegt im gemeinsamen data-Ordner.
//
// Die Abfrage entspricht findPrices() in importer/src/store.js und liefert dasselbe Format
// wie POST /prices/lookup. test/compare.test.js prüft, dass beide gleich antworten.

import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { KNOWN_CHAINS } from '../stores/chains.js';

const CHAIN_NAMES = Object.fromEntries(KNOWN_CHAINS.map((c) => [c.key, c.name]));

const UMLAUTS = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

// Gleiche Normalisierung wie importer/src/normalize.js (name_norm in prices.db).
function normName(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => UMLAUTS[c])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokens(s) {
  return normName(s).split(' ').filter((t) => t.length > 1);
}

const round1 = (n) => Math.round(n * 10) / 10;

// Gleiche Formel wie importer/src/normalize.js, damit Umkreis-Grenzen exakt übereinstimmen.
function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function findPricesInDb(db, { text, near, radiusKm = 10, limit = 50, maxAgeDays = 120 }) {
  const toks = tokens(text);
  if (!toks.length) return [];
  const where = ['(p.valid_to IS NULL OR p.valid_to >= ?)', "p.observed_at >= datetime('now', ?)"];
  const args = [new Date().toISOString().slice(0, 10), `-${Number(maxAgeDays) || 120} days`];
  for (const t of toks) {
    where.push("(' ' || pr.name_norm || ' ') LIKE ?");
    args.push(`%${t}%`);
  }
  const rows = db
    .prepare(
      `SELECT p.*, pr.ean, pr.name AS product_name, pr.brand, pr.quantity_value, pr.quantity_unit,
              s.external_id, s.osm_id, s.name AS store_name, s.street, s.postcode, s.city, s.lat, s.lon
       FROM prices p
       JOIN products pr ON pr.id = p.product_id
       LEFT JOIN stores s ON s.id = p.store_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.observed_at DESC
       LIMIT 5000`,
    )
    .all(...args);

  const latest = new Map();
  for (const r of rows) {
    const key = `${r.product_id}|${r.store_id ?? `chain:${r.chain}`}`;
    const prev = latest.get(key);
    if (!prev || (r.observed_at.slice(0, 10) === prev.observed_at.slice(0, 10) && r.is_offer && !prev.is_offer && r.price_cents < prev.price_cents)) {
      latest.set(key, r);
    }
  }

  let out = [...latest.values()];
  if (near) out = out.filter((r) => r.lat == null || distanceKm(near.lat, near.lng, r.lat, r.lon) <= radiusKm);
  out.sort((a, b) => a.price_cents - b.price_cents);
  return out.slice(0, limit).map((r) => ({
    priceId: r.id,
    product: {
      id: r.product_id,
      ean: r.ean,
      name: r.product_name,
      brand: r.brand,
      quantity: r.quantity_value == null ? null : { value: r.quantity_value, unit: r.quantity_unit },
    },
    chain: r.chain,
    store:
      r.store_id == null
        ? null
        : {
            id: r.store_id,
            externalId: r.external_id,
            osmId: r.osm_id,
            name: r.store_name,
            street: r.street,
            postcode: r.postcode,
            city: r.city,
            lat: r.lat,
            lng: r.lon,
            distanceKm: near && r.lat != null ? round1(distanceKm(near.lat, near.lng, r.lat, r.lon)) : null,
          },
    chainWide: r.store_id == null,
    priceCents: r.price_cents,
    regularPriceCents: r.regular_price_cents,
    unitPriceCents: r.unit_price_cents,
    unit: r.unit,
    isOffer: !!r.is_offer,
    validTo: r.valid_to,
    source: r.source,
    observedAt: r.observed_at,
  }));
}

/** Supermärkte, die der Importer aus Preisdaten kennt (Ersatz, wenn OpenStreetMap nicht antwortet). */
export function storesFromDb(db, { lat, lng, radiusKm }) {
  const rows = db
    .prepare(
      `SELECT chain, osm_id, name, street, postcode, city, lat, lon FROM stores
        WHERE osm_id IS NOT NULL AND lat IS NOT NULL AND lon IS NOT NULL AND external_id <> '*'`,
    )
    .all();
  const stores = [];
  const seen = new Set();
  for (const r of rows) {
    const id = `osm:${r.osm_id}`;
    if (seen.has(id)) continue;
    const d = distanceKm(lat, lng, r.lat, r.lon);
    if (d > radiusKm) continue;
    seen.add(id);
    const street = r.street || null;
    const city = [r.postcode, r.city].filter(Boolean).join(' ');
    stores.push({
      id,
      osmId: r.osm_id,
      name: r.name || CHAIN_NAMES[r.chain] || r.chain,
      chain: r.chain,
      chainName: CHAIN_NAMES[r.chain] ?? null,
      lat: r.lat,
      lng: r.lon,
      address: [street, city].filter(Boolean).join(', ') || null,
      openingHours: null,
      distanceKm: round1(d),
    });
  }
  return stores.sort((a, b) => a.distanceKm - b.distanceKm);
}

/** Öffnet prices.db nur lesend, sobald es die Datei gibt (entsteht beim ersten Import-Lauf). */
export function createPricesDbReader(path) {
  let db = null;
  return function get() {
    if (db || !path || !existsSync(path)) return db;
    try {
      db = new DatabaseSync(path, { readOnly: true });
      db.exec('PRAGMA busy_timeout = 5000');
    } catch {
      db = null;
    }
    return db;
  };
}

/** Preise für alle Begriffe direkt aus prices.db, gleiches Format wie die Importer-Antwort. */
export function lookupPricesInDb(db, terms, near, radiusKm) {
  const results = {};
  for (const term of terms) {
    const prices = findPricesInDb(db, { text: String(term), near, radiusKm, limit: 50 });
    const cheapestByChain = {};
    for (const p of prices) if (!cheapestByChain[p.chain]) cheapestByChain[p.chain] = p;
    results[term] = { prices, cheapestByChain };
  }
  return results;
}

/**
 * Alle aktuellen Angebote (oder alle neuesten Preise) im Umkreis direkt aus prices.db.
 * Entspricht browsePrices() in importer/src/store.js bzw. POST /offers des Importers.
 */
export function browsePricesInDb(db, { near = null, radiusKm = 10, chains = null, text = null, onlyOffers = true, maxAgeDays, limit = 2000 } = {}) {
  const ageDays = Number(maxAgeDays) || (onlyOffers ? 21 : 60);
  const where = ['(p.valid_to IS NULL OR p.valid_to >= ?)', "p.observed_at >= datetime('now', ?)"];
  const args = [new Date().toISOString().slice(0, 10), `-${ageDays} days`];
  if (text) {
    for (const t of tokens(text)) {
      where.push("(' ' || pr.name_norm || ' ') LIKE ?");
      args.push(`%${t}%`);
    }
  }
  if (chains?.length) {
    where.push(`p.chain IN (${chains.map(() => '?').join(', ')})`);
    args.push(...chains);
  }
  const rows = db
    .prepare(
      `SELECT p.*, pr.ean, pr.name AS product_name, pr.brand, pr.quantity_value, pr.quantity_unit,
              s.osm_id, s.name AS store_name, s.street, s.postcode, s.city, s.lat, s.lon
       FROM prices p
       JOIN products pr ON pr.id = p.product_id
       LEFT JOIN stores s ON s.id = p.store_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.observed_at DESC, p.id DESC
       LIMIT 50000`,
    )
    .all(...args);

  const latest = new Map();
  for (const r of rows) {
    const key = `${r.product_id}|${r.store_id ?? `chain:${r.chain}`}`;
    const prev = latest.get(key);
    if (!prev || (r.observed_at.slice(0, 10) === prev.observed_at.slice(0, 10) && r.is_offer && !prev.is_offer && r.price_cents < prev.price_cents)) {
      latest.set(key, r);
    }
  }

  const out = [];
  for (const r of latest.values()) {
    if (onlyOffers && !r.is_offer) continue;
    let dist = null;
    if (near && r.lat != null && r.lon != null) {
      dist = distanceKm(near.lat, near.lng, r.lat, r.lon);
      if (dist > radiusKm) continue;
    }
    out.push({
      priceId: r.id,
      product: {
        id: r.product_id,
        ean: r.ean,
        name: r.product_name,
        brand: r.brand,
        quantity: r.quantity_value == null ? null : { value: r.quantity_value, unit: r.quantity_unit },
      },
      chain: r.chain,
      store:
        r.store_id == null
          ? null
          : {
              id: r.store_id,
              osmId: r.osm_id,
              name: r.store_name,
              street: r.street,
              postcode: r.postcode,
              city: r.city,
              distanceKm: dist == null ? null : round1(dist),
            },
      chainWide: r.store_id == null,
      priceCents: r.price_cents,
      regularPriceCents: r.regular_price_cents,
      unitPriceCents: r.unit_price_cents,
      unit: r.unit,
      isOffer: !!r.is_offer,
      validTo: r.valid_to,
      source: r.source,
      observedAt: r.observed_at,
    });
  }
  out.sort((a, b) => a.priceCents - b.priceCents || a.priceId - b.priceId);
  return out.slice(0, Math.max(1, Math.min(Number(limit) || 2000, 5000)));
}
