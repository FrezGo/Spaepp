// GET /api/lists/:id/compare[?radius=10]
// Compares the open items of a list across all supermarkets around the list's location.

import { createStoreFinder, DEFAULT_RADIUS_KM, MAX_RADIUS_KM } from '../stores/index.js';
import { compareStores } from './compute.js';

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/** Asks the price importer (internal service) for prices of all terms near a point. */
export function createImporterLookup(baseUrl, fetchImpl = fetch) {
  return async function lookupPrices(terms, near, radiusKm) {
    const res = await fetchImpl(`${baseUrl}/prices/lookup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ terms, near, radiusKm }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`importer responded ${res.status}`);
    return (await res.json()).results ?? {};
  };
}

export async function compareRoutes(app, { fetchStores, lookupPrices } = {}) {
  const { db, requireUser, requireMember } = app;
  const findStoresNearby = createStoreFinder({ db, ...(fetchStores ? { fetchStores } : {}) });
  const lookup = lookupPrices ?? createImporterLookup(process.env.IMPORTER_URL || 'http://importer:8081');

  app.get('/api/lists/:id/compare', async (req) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    if (list.location_lat == null) throw httpError(409, 'Die Liste hat noch keinen Standort');
    const radiusKm = req.query.radius ? Number(req.query.radius) : DEFAULT_RADIUS_KM;
    if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > MAX_RADIUS_KM) throw httpError(400, 'Radius ungültig');

    const items = db
      .prepare('SELECT id, name, quantity FROM items WHERE list_id = ? AND checked = 0 ORDER BY position')
      .all(list.id);
    const near = { lat: list.location_lat, lng: list.location_lng };

    let found;
    try {
      found = await findStoresNearby({ ...near, radiusKm });
    } catch (err) {
      req.log.error(err, 'Marktsuche fehlgeschlagen');
      throw httpError(502, 'Marktsuche gerade nicht erreichbar, bitte später nochmal versuchen');
    }

    let results = {};
    if (items.length) {
      try {
        const terms = [...new Set(items.map((i) => i.name))];
        results = await lookup(terms, near, radiusKm);
      } catch (err) {
        req.log.error(err, 'Preisabfrage fehlgeschlagen');
        throw httpError(502, 'Preisdaten gerade nicht erreichbar, bitte später nochmal versuchen');
      }
    }

    return {
      ...compareStores(found.stores, items, results),
      radiusKm,
      storesTotal: found.stores.length,
      storesStale: !!found.stale,
      attribution: '© OpenStreetMap-Mitwirkende (ODbL) · Preise u. a. von Open Prices / Open Food Facts (ODbL)',
    };
  });
}
