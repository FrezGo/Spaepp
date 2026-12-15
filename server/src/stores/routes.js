// HTTP-Routen für die Markt-Suche.
//
//   GET /api/lists/:id/stores[?radius=10]   Märkte rund um den Standort der Liste
//   GET /api/stores/nearby?lat=..&lng=..[&radius=10]   Märkte rund um einen beliebigen Punkt
//
// Antwort: { stores: [{ id, name, chain, chainName, lat, lng, address, openingHours, distanceKm }],
//            radiusKm, fetchedAt, stale, attribution }

import { createStoreFinder, DEFAULT_RADIUS_KM, MAX_RADIUS_KM } from './nearby.js';

const ATTRIBUTION = '© OpenStreetMap-Mitwirkende (ODbL)';

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function parseRadius(value) {
  if (value === undefined || value === '') return DEFAULT_RADIUS_KM;
  const r = Number(value);
  if (!Number.isFinite(r) || r <= 0 || r > MAX_RADIUS_KM) throw httpError(400, `Radius muss zwischen 0 und ${MAX_RADIUS_KM} km liegen`);
  return r;
}

function parseCoord(value, min, max, label) {
  const n = Number(value);
  if (value === undefined || value === '' || !Number.isFinite(n) || n < min || n > max) throw httpError(400, `${label} ungültig`);
  return n;
}

/**
 * Fastify-Plugin. Nutzt app.db, app.requireUser und app.requireMember (Decorators aus app.js).
 * Option `fetchStores` ersetzt die Overpass-Abfrage (für Tests).
 */
export async function storesRoutes(app, { fetchStores } = {}) {
  const { db, requireUser, requireMember } = app;
  const findStoresNearby = createStoreFinder({ db, fetchStores });

  async function search(lat, lng, radiusKm) {
    try {
      return { ...(await findStoresNearby({ lat, lng, radiusKm })), attribution: ATTRIBUTION };
    } catch (err) {
      app.log.error(err, 'Marktsuche fehlgeschlagen');
      throw httpError(502, 'Marktsuche gerade nicht erreichbar, bitte später nochmal versuchen');
    }
  }

  app.get('/api/stores/nearby', async (req) => {
    requireUser(req);
    const lat = parseCoord(req.query.lat, -90, 90, 'Breitengrad');
    const lng = parseCoord(req.query.lng, -180, 180, 'Längengrad');
    return search(lat, lng, parseRadius(req.query.radius));
  });

  app.get('/api/lists/:id/stores', async (req) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    if (list.location_lat == null || list.location_lng == null) {
      throw httpError(409, 'Die Liste hat noch keinen Standort');
    }
    return search(list.location_lat, list.location_lng, parseRadius(req.query.radius));
  });
}
