// GET /api/lists/:id/compare[?radius=10]
// Compares the open items of a list across all supermarkets around the list's location.
//
// Robust against the two outside dependencies:
//  - Prices: asked from the importer service (http://importer:8081). If it can't be reached
//    (e.g. the server container sits in another Docker network than the importer, or the
//    importer restarts), prices are read directly from the shared prices.db (read-only).
//  - Stores: OpenStreetMap/Overpass (cached 7 days). If it fails and nothing is cached,
//    the stores the importer knows from price data are used instead.
// Everything together stays well below Cloudflare's 100 s tunnel limit.

import { createStoreFinder, DEFAULT_RADIUS_KM, MAX_RADIUS_KM } from '../stores/index.js';
import { compareStores } from './compute.js';
import { createPricesDbReader, lookupPricesInDb, storesFromDb } from './localPrices.js';

const IMPORTER_TIMEOUT_MS = 15_000;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/** Asks the price importer (internal service) for prices of all terms near a point. */
export function createImporterLookup(baseUrl, fetchImpl = fetch, timeoutMs = IMPORTER_TIMEOUT_MS) {
  return async function lookupPrices(terms, near, radiusKm) {
    const res = await fetchImpl(`${baseUrl}/prices/lookup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ terms, near, radiusKm }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`importer responded ${res.status}`);
    const data = await res.json();
    if (!data || typeof data.results !== 'object' || data.results === null) throw new Error('importer sent no results');
    return data.results;
  };
}

export async function compareRoutes(app, { fetchStores, lookupPrices, pricesDbPath = null } = {}) {
  const { db, requireUser, requireMember } = app;
  const findStoresNearby = createStoreFinder({ db, ...(fetchStores ? { fetchStores } : {}) });
  const lookup = lookupPrices ?? createImporterLookup(process.env.IMPORTER_URL || 'http://importer:8081');
  const pricesDb = createPricesDbReader(pricesDbPath);

  async function getPrices(terms, near, radiusKm, log) {
    try {
      return await lookup(terms, near, radiusKm);
    } catch (err) {
      const pdb = pricesDb();
      if (!pdb) {
        log.error(err, 'Preisabfrage fehlgeschlagen, prices.db nicht vorhanden');
        throw httpError(502, 'Preisdaten gerade nicht erreichbar. Läuft der Dienst „importer“ im Dockge-Stack? Bitte später nochmal versuchen.');
      }
      log.warn({ err: err.message }, 'Importer nicht erreichbar, lese Preise direkt aus prices.db');
      try {
        return lookupPricesInDb(pdb, terms, near, radiusKm);
      } catch (dbErr) {
        log.error(dbErr, 'Preisabfrage aus prices.db fehlgeschlagen');
        throw httpError(502, 'Preisdaten gerade nicht erreichbar, bitte später nochmal versuchen');
      }
    }
  }

  async function getStores(near, radiusKm, log) {
    try {
      return await findStoresNearby({ ...near, radiusKm });
    } catch (err) {
      let stores = [];
      try {
        const pdb = pricesDb();
        if (pdb) stores = storesFromDb(pdb, { ...near, radiusKm });
      } catch (dbErr) {
        log.warn({ err: dbErr.message }, 'Märkte aus prices.db nicht lesbar');
      }
      if (!stores.length) {
        log.error(err, 'Marktsuche fehlgeschlagen');
        throw httpError(502, 'Marktsuche gerade nicht erreichbar, bitte später nochmal versuchen');
      }
      log.warn({ err: err.message }, 'OpenStreetMap nicht erreichbar, nutze Märkte aus den Preisdaten');
      return { stores, stale: true };
    }
  }

  app.get('/api/lists/:id/compare', async (req) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    if (list.location_lat == null || list.location_lng == null) throw httpError(409, 'Die Liste hat noch keinen Standort');
    const radiusKm = req.query.radius ? Number(req.query.radius) : DEFAULT_RADIUS_KM;
    if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > MAX_RADIUS_KM) throw httpError(400, 'Radius ungültig');

    const items = db
      .prepare('SELECT id, name, quantity FROM items WHERE list_id = ? AND checked = 0 ORDER BY position')
      .all(list.id);
    const near = { lat: list.location_lat, lng: list.location_lng };
    const terms = [...new Set(items.map((i) => i.name))];

    // Stores and prices are independent, so both are fetched at the same time.
    const [found, results] = await Promise.all([
      getStores(near, radiusKm, req.log),
      terms.length ? getPrices(terms, near, radiusKm, req.log) : {},
    ]);

    return {
      ...compareStores(found.stores, items, results ?? {}),
      radiusKm,
      storesTotal: found.stores.length,
      storesStale: !!found.stale,
      attribution: '© OpenStreetMap-Mitwirkende (ODbL) · Preise u. a. von Open Prices / Open Food Facts (ODbL)',
    };
  });
}
