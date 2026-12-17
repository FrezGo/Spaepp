// Fragt Supermärkte rund um einen Punkt bei der OpenStreetMap Overpass-API ab.
// Kostenlos und ohne API-Schlüssel. Daten © OpenStreetMap-Mitwirkende (ODbL).

import { detectChain } from './chains.js';

export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

// Overpass verlangt eine aussagekräftige Kennung, sonst werden Anfragen abgewiesen (HTTP 406/429).
const USER_AGENT = `Spaepp/1.0 (self-hosted shopping list app${process.env.OVERPASS_CONTACT ? `; ${process.env.OVERPASS_CONTACT}` : ''})`;

export function buildQuery(lat, lng, radiusM) {
  const r = Math.round(radiusM);
  return `[out:json][timeout:25];
(
  nwr["shop"="supermarket"](around:${r},${lat},${lng});
);
out center tags;`;
}

/** Entfernung in km (Haversine). */
export function distanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(a));
}

function address(tags) {
  const street = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ');
  const city = [tags['addr:postcode'], tags['addr:city']].filter(Boolean).join(' ');
  return [street, city].filter(Boolean).join(', ') || null;
}

/** Wandelt Overpass-Elemente in unsere Markt-Objekte um (ohne Entfernung). */
export function parseElements(elements = []) {
  const stores = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (tags.disused === 'yes' || tags['disused:shop'] || tags.shop !== 'supermarket') continue;
    const chain = detectChain(tags);
    stores.push({
      id: `osm:${el.type}/${el.id}`,
      osmId: `${el.type}/${el.id}`, // gleiches Format wie stores.osm_id im Preis-Importer
      name: tags.name ?? chain?.name ?? 'Supermarkt',
      chain: chain?.key ?? null,
      chainName: chain?.name ?? null,
      lat,
      lng,
      address: address(tags),
      openingHours: tags.opening_hours ?? null,
    });
  }
  return stores;
}

/**
 * Holt Supermärkte im Umkreis. Probiert mehrere öffentliche Overpass-Server nacheinander.
 * Alle Versuche zusammen dauern höchstens `totalMs`, damit die Anfrage der App nicht am
 * 100-Sekunden-Limit des Cloudflare-Tunnels scheitert.
 * @returns {Promise<Array>} Märkte ohne Entfernungsfeld
 */
export async function fetchSupermarkets(
  lat,
  lng,
  radiusM,
  { fetchImpl = fetch, endpoints = OVERPASS_ENDPOINTS, timeoutMs = 25_000, totalMs = 45_000, now = Date.now } = {},
) {
  const body = new URLSearchParams({ data: buildQuery(lat, lng, radiusM) });
  const deadline = now() + totalMs;
  let lastError;
  for (const url of endpoints) {
    const remaining = deadline - now();
    if (remaining < 1000) break;
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(Math.min(timeoutMs, remaining)),
      });
      if (!res.ok) throw new Error(`Overpass ${url} antwortete mit ${res.status}`);
      const data = await res.json();
      if (!data || !Array.isArray(data.elements)) throw new Error(`Overpass ${url} lieferte keine Daten`);
      // Bei Zeitüberschreitung o. Ä. antwortet Overpass mit Status 200, aber unvollständigen
      // Daten und einem Hinweis in "remark". Solche Antworten nicht verwenden (und nicht cachen).
      if (typeof data.remark === 'string' && /error/i.test(data.remark)) {
        throw new Error(`Overpass ${url}: ${data.remark.slice(0, 200)}`);
      }
      return parseElements(data.elements);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError ?? new Error('Kein Overpass-Server erreichbar');
}
