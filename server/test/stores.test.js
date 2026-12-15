import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { buildApp } from '../src/app.js';
import { detectChain, parseElements, distanceKm, createStoreFinder, fetchSupermarkets } from '../src/stores/index.js';

// Beispielantwort von Overpass rund um Berlin-Mitte (52.52, 13.405)
const OVERPASS_SAMPLE = {
  elements: [
    { type: 'node', id: 1, lat: 52.521, lon: 13.406, tags: { shop: 'supermarket', brand: 'REWE', name: 'REWE City', 'addr:street': 'Alexanderplatz', 'addr:housenumber': '1', 'addr:postcode': '10178', 'addr:city': 'Berlin', opening_hours: 'Mo-Sa 07:00-22:00' } },
    { type: 'way', id: 2, center: { lat: 52.53, lon: 13.41 }, tags: { shop: 'supermarket', brand: 'ALDI Nord', name: 'ALDI' } },
    { type: 'node', id: 3, lat: 52.6, lon: 13.405, tags: { shop: 'supermarket', name: 'Lidl' } }, // ca. 8,9 km
    { type: 'node', id: 4, lat: 52.7, lon: 13.405, tags: { shop: 'supermarket', name: 'Edeka Weit weg' } }, // ca. 20 km
    { type: 'node', id: 5, lat: 52.522, lon: 13.4, tags: { shop: 'supermarket', name: 'Kiez-Markt Müller' } },
    { type: 'node', id: 6, lat: 52.523, lon: 13.401, tags: { shop: 'supermarket', name: 'Alter Markt', disused: 'yes' } },
    { type: 'node', id: 7, tags: { shop: 'supermarket', name: 'ohne Koordinaten' } },
  ],
};

test('erkennt Ketten aus OSM-Tags', () => {
  assert.equal(detectChain({ brand: 'ALDI SÜD' }).key, 'aldi_sued');
  assert.equal(detectChain({ brand: 'Aldi Nord' }).key, 'aldi_nord');
  assert.equal(detectChain({ name: 'REWE City' }).key, 'rewe');
  assert.equal(detectChain({ brand: 'Netto Marken-Discount' }).key, 'netto_marken_discount');
  assert.equal(detectChain({ name: 'Netto', operator: 'Netto ApS & Co. KG' }).key, 'netto_marken_discount');
  assert.equal(detectChain({ brand: 'Netto', operator: 'Netto Stavenhagen' }).key, 'netto_marken_discount');
  assert.equal(detectChain({ brand: 'netto stavenhagen' }).key, 'netto_nord');
  assert.equal(detectChain({ name: 'E center Meier' }).key, 'edeka');
  assert.equal(detectChain({ name: 'Marktkauf' }).key, 'edeka');
  assert.equal(detectChain({ name: 'PENNY' }).key, 'penny');
  assert.equal(detectChain({ name: 'Kaufland' }).key, 'kaufland');
  assert.equal(detectChain({ name: 'Kiez-Markt Müller' }), null);
});

test('wandelt Overpass-Elemente um und überspringt kaputte', () => {
  const stores = parseElements(OVERPASS_SAMPLE.elements);
  assert.equal(stores.length, 5);
  const rewe = stores.find((s) => s.id === 'osm:node/1');
  assert.deepEqual(rewe, {
    id: 'osm:node/1', name: 'REWE City', chain: 'rewe', chainName: 'Rewe', lat: 52.521, lng: 13.406,
    address: 'Alexanderplatz 1, 10178 Berlin', openingHours: 'Mo-Sa 07:00-22:00',
  });
  assert.equal(stores.find((s) => s.id === 'osm:way/2').lat, 52.53);
});

test('Entfernung stimmt ungefähr', () => {
  const d = distanceKm(52.52, 13.405, 48.137, 11.575); // Berlin–München ~504 km
  assert.ok(d > 500 && d < 510, String(d));
});

test('filtert auf 10 km, sortiert und cacht', async () => {
  const db = new DatabaseSync(':memory:');
  let calls = 0;
  let clock = 1_000_000;
  const find = createStoreFinder({
    db,
    now: () => clock,
    fetchStores: async (lat, lng, radiusM) => {
      calls++;
      assert.equal(radiusM, 11_500); // 10 km + Rand für die Rasterrundung
      return parseElements(OVERPASS_SAMPLE.elements);
    },
  });

  const r1 = await find({ lat: 52.52, lng: 13.405 });
  assert.deepEqual(r1.stores.map((s) => s.id), ['osm:node/1', 'osm:node/5', 'osm:way/2', 'osm:node/3']);
  assert.ok(r1.stores.every((s, i, a) => i === 0 || a[i - 1].distanceKm <= s.distanceKm));
  assert.equal(r1.stale, false);

  // Gleiche Rasterzelle (200 m daneben) -> Cache, keine neue Abfrage
  await find({ lat: 52.5215, lng: 13.4055 });
  assert.equal(calls, 1);

  // Gleichzeitige Anfragen für eine neue Zelle -> nur eine Abfrage
  await Promise.all([find({ lat: 48.137, lng: 11.575 }), find({ lat: 48.137, lng: 11.575 })]);
  assert.equal(calls, 2);

  // Nach 8 Tagen wird neu geladen
  clock += 8 * 24 * 3600_000;
  await find({ lat: 52.52, lng: 13.405 });
  assert.equal(calls, 3);
});

test('zeigt alte Daten, wenn OpenStreetMap ausfällt', async () => {
  const db = new DatabaseSync(':memory:');
  let clock = 0;
  let fail = false;
  const find = createStoreFinder({
    db,
    now: () => clock,
    fetchStores: async () => {
      if (fail) throw new Error('down');
      return parseElements(OVERPASS_SAMPLE.elements);
    },
  });
  await find({ lat: 52.52, lng: 13.405 });
  fail = true;
  clock += 30 * 24 * 3600_000;
  const r = await find({ lat: 52.52, lng: 13.405 });
  assert.equal(r.stale, true);
  assert.equal(r.stores.length, 4);
  await assert.rejects(find({ lat: 10, lng: 10 }));
});

test('Overpass-Abfrage probiert den nächsten Server, wenn einer ausfällt', async () => {
  const urls = [];
  const stores = await fetchSupermarkets(52.52, 13.405, 11_500, {
    endpoints: ['https://a.example/api', 'https://b.example/api'],
    fetchImpl: async (url, init) => {
      urls.push(url);
      assert.match(init.body.get('data'), /nwr\["shop"="supermarket"\]\(around:11500,52.52,13.405\)/);
      if (url.includes('a.example')) return new Response('busy', { status: 429 });
      return Response.json(OVERPASS_SAMPLE);
    },
  });
  assert.deepEqual(urls, ['https://a.example/api', 'https://b.example/api']);
  assert.equal(stores.length, 5);
});

// ---------- HTTP-Routen ----------
let app;
let base;
let overpassDown = false;

before(async () => {
  app = buildApp({
    fetchStores: async () => {
      if (overpassDown) throw new Error('down');
      return parseElements(OVERPASS_SAMPLE.elements);
    },
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => app.close());

async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

test('GET /api/lists/:id/stores liefert Märkte rund um den Listen-Standort', async () => {
  const { data: anna } = await call('POST', '/api/auth/register', { body: { name: 'anna', email: 'anna@test.de', password: 'geheim123' } });
  const { data: ben } = await call('POST', '/api/auth/register', { body: { name: 'ben', email: 'ben@test.de', password: 'geheim123' } });

  const { data: withLoc } = await call('POST', '/api/lists', { token: anna.token, body: { name: 'Woche', location: { label: 'Zuhause', lat: 52.52, lng: 13.405 } } });
  const { data: noLoc } = await call('POST', '/api/lists', { token: anna.token, body: { name: 'Ohne Ort' } });

  const r = await call('GET', `/api/lists/${withLoc.list.id}/stores`, { token: anna.token });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.radiusKm, 10);
  assert.equal(r.data.stores.length, 4);
  assert.equal(r.data.stores[0].chain, 'rewe');
  assert.match(r.data.attribution, /OpenStreetMap/);

  const small = await call('GET', `/api/lists/${withLoc.list.id}/stores?radius=2`, { token: anna.token });
  assert.equal(small.data.stores.length, 3);

  assert.equal((await call('GET', `/api/lists/${withLoc.list.id}/stores`)).status, 401);
  assert.equal((await call('GET', `/api/lists/${withLoc.list.id}/stores`, { token: ben.token })).status, 404);
  assert.equal((await call('GET', `/api/lists/${noLoc.list.id}/stores`, { token: anna.token })).status, 409);
  assert.equal((await call('GET', `/api/lists/${withLoc.list.id}/stores?radius=500`, { token: anna.token })).status, 400);
});

test('GET /api/stores/nearby prüft Eingaben und meldet Ausfälle', async () => {
  const { data: carl } = await call('POST', '/api/auth/login', { body: { email: 'anna@test.de', password: 'geheim123' } });
  const ok = await call('GET', '/api/stores/nearby?lat=52.52&lng=13.405', { token: carl.token });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.stores.length, 4);
  assert.equal((await call('GET', '/api/stores/nearby?lat=abc&lng=13', { token: carl.token })).status, 400);
  overpassDown = true;
  const down = await call('GET', '/api/stores/nearby?lat=1&lng=1', { token: carl.token });
  assert.equal(down.status, 502);
  assert.match(down.data.error, /Marktsuche/);
});
