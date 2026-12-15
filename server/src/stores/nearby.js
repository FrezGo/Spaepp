// Supermärkte im Umkreis eines Standorts finden, mit Cache in SQLite.
//
// Cache-Idee: Der Standort wird auf ein Raster von ca. 1 km gerundet. Für jede Rasterzelle
// fragen wir einmal OpenStreetMap mit etwas größerem Radius ab und speichern das Ergebnis
// 7 Tage. Danach filtern wir lokal auf den genauen Radius. So teilen sich nahe beieinander
// liegende Listen einen Cache-Eintrag, und Overpass wird nur selten angefragt.

import { fetchSupermarkets, distanceKm } from './overpass.js';

export const DEFAULT_RADIUS_KM = 10;
export const MAX_RADIUS_KM = 25;
const GRID_DEG = 0.01; // ~1,1 km Nord-Süd
const FETCH_MARGIN_KM = 1.5; // deckt die Rundung auf die Rasterzelle ab
const CACHE_TTL_MS = 7 * 24 * 3600_000;

export function ensureStoreTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS store_cache (
      cache_key TEXT PRIMARY KEY,
      stores_json TEXT NOT NULL,
      fetched_at INTEGER NOT NULL
    );
  `);
}

function cacheCell(lat, lng, radiusKm) {
  const cellLat = Math.round(lat / GRID_DEG) * GRID_DEG;
  const cellLng = Math.round(lng / GRID_DEG) * GRID_DEG;
  // Radius in 5-km-Stufen, damit 10 km und 8 km denselben Eintrag nutzen.
  const fetchRadiusKm = Math.ceil(radiusKm / 5) * 5 + FETCH_MARGIN_KM;
  return {
    key: `${cellLat.toFixed(2)},${cellLng.toFixed(2)},${fetchRadiusKm}`,
    lat: Number(cellLat.toFixed(5)),
    lng: Number(cellLng.toFixed(5)),
    fetchRadiusKm,
  };
}

/**
 * Erzeugt eine Such-Funktion mit eigenem Cache und Schutz vor Doppelabfragen.
 * @param {{ db: import('node:sqlite').DatabaseSync, fetchStores?: Function, now?: () => number }} opts
 */
export function createStoreFinder({ db, fetchStores = fetchSupermarkets, now = Date.now } = {}) {
  ensureStoreTables(db);
  const getStmt = db.prepare('SELECT stores_json, fetched_at FROM store_cache WHERE cache_key = ?');
  const putStmt = db.prepare(
    'INSERT INTO store_cache (cache_key, stores_json, fetched_at) VALUES (?, ?, ?) ' +
      'ON CONFLICT(cache_key) DO UPDATE SET stores_json = excluded.stores_json, fetched_at = excluded.fetched_at',
  );
  const inflight = new Map();

  async function loadCell(cell) {
    const cached = getStmt.get(cell.key);
    if (cached && now() - cached.fetched_at < CACHE_TTL_MS) {
      return { stores: JSON.parse(cached.stores_json), fetchedAt: cached.fetched_at, stale: false };
    }
    if (inflight.has(cell.key)) return inflight.get(cell.key);
    const promise = (async () => {
      try {
        const stores = await fetchStores(cell.lat, cell.lng, cell.fetchRadiusKm * 1000);
        const fetchedAt = now();
        putStmt.run(cell.key, JSON.stringify(stores), fetchedAt);
        return { stores, fetchedAt, stale: false };
      } catch (err) {
        // OpenStreetMap nicht erreichbar: lieber alte Daten zeigen als gar keine.
        if (cached) return { stores: JSON.parse(cached.stores_json), fetchedAt: cached.fetched_at, stale: true };
        throw err;
      } finally {
        inflight.delete(cell.key);
      }
    })();
    inflight.set(cell.key, promise);
    return promise;
  }

  /**
   * @returns {Promise<{ stores: Array, radiusKm: number, fetchedAt: string, stale: boolean }>}
   *   stores sind nach Entfernung sortiert und haben `distanceKm` (1 Nachkommastelle).
   */
  return async function findStoresNearby({ lat, lng, radiusKm = DEFAULT_RADIUS_KM }) {
    const cell = cacheCell(lat, lng, radiusKm);
    const { stores, fetchedAt, stale } = await loadCell(cell);
    const result = [];
    const seen = new Set();
    for (const s of stores) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      const d = distanceKm(lat, lng, s.lat, s.lng);
      if (d <= radiusKm) result.push({ ...s, distanceKm: Math.round(d * 10) / 10 });
    }
    result.sort((a, b) => a.distanceKm - b.distanceKm);
    return { stores: result, radiusKm, fetchedAt: new Date(fetchedAt).toISOString(), stale };
  };
}
