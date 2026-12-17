// Preis-Tracker für einen Kasten Paulaner Spezi: Kasten-Erkennung, Umkreis, Verlauf, Preis melden.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app.js';
import { TRACKED_PRODUCTS, isCrate, createImporterReport } from '../src/tracker/index.js';
// Der echte Importer, damit gemeldete Preise wirklich in prices.db landen und im Tracker auftauchen.
import { openPricesDb } from '../../importer/src/db.js';
import { createStore } from '../../importer/src/store.js';
import { createHttpServer } from '../../importer/src/http.js';

const SPEZI = TRACKED_PRODUCTS['paulaner-spezi'];
const NEAR = { lat: 52.52, lng: 13.405 };
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();

let dir;
let pricesDbPath;
let importer;
let importerUrl;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'spaepp-tracker-'));
  pricesDbPath = join(dir, 'prices.db');
  const store = createStore(openPricesDb(pricesDbPath));
  const crate = store.upsertProduct({ ean: '4066600641919', name: 'Paulaner Spezi 20 x 0,5 l', brand: 'Paulaner', quantityValue: 10000, quantityUnit: 'ml' });
  const crateText = store.upsertProduct({ sourceKey: 'user:paulaner spezi kasten', name: 'Paulaner Spezi Kasten' });
  const bottle = store.upsertProduct({ ean: '4066600641902', name: 'Paulaner Spezi 0,5 l', quantityValue: 500, quantityUnit: 'ml' });
  const zero = store.upsertProduct({ ean: '4066600000001', name: 'Paulaner Spezi Zero 20 x 0,5 l', quantityValue: 10000, quantityUnit: 'ml' });
  const rewe = store.upsertStore({ chain: 'rewe', externalId: 'osm:node/1', osmId: 'node/1', name: 'REWE City', lat: 52.521, lon: 13.406 });
  const edeka = store.upsertStore({ chain: 'edeka', externalId: 'osm:node/3', osmId: 'node/3', name: 'EDEKA Kiez', lat: 52.53, lon: 13.42 });
  const far = store.upsertStore({ chain: 'lidl', externalId: 'osm:node/9', osmId: 'node/9', name: 'Lidl München', lat: 48.137, lon: 11.575 });
  let ref = 0;
  const add = (productId, storeId, chain, priceCents, observedAt, extra = {}) =>
    store.addPrice({ productId, storeId, chain, priceCents, source: 'openprices', sourceRef: String(++ref), observedAt, ...extra });

  // Verlauf bei REWE: 16,99 -> 14,99 (Angebot, abgelaufen) -> 17,49 heute
  add(crate, rewe, 'rewe', 1699, daysAgo(40));
  add(crate, rewe, 'rewe', 1499, daysAgo(20), { isOffer: true, validTo: daysAgo(14).slice(0, 10) });
  add(crate, rewe, 'rewe', 1749, daysAgo(1));
  // EDEKA aktuell günstiger
  add(crateText, edeka, 'edeka', 1599, daysAgo(3));
  // Aldi kettenweit (Aldi hat einen Markt im Umkreis)
  add(crate, null, 'aldi-sued', 1649, daysAgo(2));
  // Netto kettenweit, aber kein Netto im Umkreis
  add(crate, null, 'netto', 1199, daysAgo(2));
  // Zählt nicht: zu weit weg, Einzelflasche, Zero-Variante, älter als der Verlauf
  add(crate, far, 'lidl', 999, daysAgo(1));
  add(bottle, rewe, 'rewe', 109, daysAgo(1));
  add(zero, rewe, 'rewe', 1299, daysAgo(1));
  add(crate, rewe, 'rewe', 899, daysAgo(400));

  importer = createHttpServer({ store, triggerImport: () => {} });
  await new Promise((r) => importer.listen(0, '127.0.0.1', r));
  importerUrl = `http://127.0.0.1:${importer.address().port}`;
});

after(() => {
  importer?.close();
  rmSync(dir, { recursive: true, force: true });
});

const OSM_STORES = async () => [
  { id: 'osm:node/1', osmId: 'node/1', name: 'REWE City', chain: 'rewe', chainName: 'Rewe', lat: 52.521, lng: 13.406, address: 'Alexanderplatz 1' },
  { id: 'osm:node/2', osmId: 'node/2', name: 'ALDI SÜD', chain: 'aldi-sued', chainName: 'Aldi Süd', lat: 52.53, lng: 13.41, address: null },
  { id: 'osm:node/3', osmId: 'node/3', name: 'EDEKA Kiez', chain: 'edeka', chainName: 'Edeka', lat: 52.53, lng: 13.42, address: null },
];

async function setup(opts = {}) {
  const app = buildApp({ fetchStores: OSM_STORES, pricesDbPath, reportPrice: createImporterReport(importerUrl), ...opts });
  await app.ready();
  const call = async (method, url, token, body) => {
    const res = await app.inject({ method, url, headers: token ? { authorization: `Bearer ${token}` } : {}, payload: body });
    return { status: res.statusCode, data: res.json() };
  };
  const { data: reg } = await call('POST', '/api/auth/register', null, { name: 'A', email: 'a@t.de', password: 'geheim123' });
  return { app, call, token: reg.token };
}

test('isCrate: Kasten ja, Einzelflasche, Zero und Fremdprodukte nein', () => {
  const row = (product_name, price_cents, quantity_value = null, quantity_unit = null) => ({ product_name, price_cents, quantity_value, quantity_unit });
  assert.equal(isCrate(SPEZI, row('Paulaner Spezi 20 x 0,5 l', 1699)), true);
  assert.equal(isCrate(SPEZI, row('Paulaner Spezi', 1699, 10000, 'ml')), true);
  assert.equal(isCrate(SPEZI, row('Paulaner Spezi Kasten', 1599)), true);
  assert.equal(isCrate(SPEZI, row('Paulaner Spezi 24x0,33l', 1899)), true);
  assert.equal(isCrate(SPEZI, row('Paulaner Spezi 0,5 l', 109, 500, 'ml')), false);
  assert.equal(isCrate(SPEZI, row('Paulaner Spezi 6 x 0,5 l', 549)), false);
  assert.equal(isCrate(SPEZI, row('Paulaner Spezi Zero 20 x 0,5 l', 1599)), false);
  assert.equal(isCrate(SPEZI, row('Paulaner Weißbier 20 x 0,5 l', 1899)), false);
  assert.equal(isCrate(SPEZI, row('Spezi Kasten', 1299)), false);
  assert.equal(isCrate(SPEZI, row('Paulaner Spezi Kasten', 99)), false, 'Preis unplausibel für einen Kasten');
});

test('ohne Liste mit Standort: 409 mit Hinweis', async () => {
  const { app, call, token } = await setup();
  const res = await call('GET', '/api/tracker/paulaner-spezi', token);
  assert.equal(res.status, 409);
  assert.match(res.data.error, /Liste mit Standort/);
  assert.equal((await call('GET', '/api/tracker/gibts-nicht', token)).status, 404);
  assert.equal((await call('GET', '/api/tracker/paulaner-spezi', null)).status, 401);
  await app.close();
});

test('bester Preis, Preise je Markt und Verlauf im Umkreis', async () => {
  const { app, call, token } = await setup();
  await call('POST', '/api/lists', token, { name: 'Ohne Ort' });
  const { data } = await call('POST', '/api/lists', token, { name: 'Zuhause', location: { label: 'Berlin', ...NEAR } });
  const res = await call('GET', '/api/tracker/paulaner-spezi', token);
  assert.equal(res.status, 200, JSON.stringify(res.data));
  const t = res.data;
  assert.equal(t.list.id, data.list.id);
  assert.equal(t.product.size, 'Kasten 20 × 0,5 l');
  assert.deepEqual(
    t.current.map((c) => [c.store.name, c.priceCents, c.store.allBranches]),
    [['EDEKA Kiez', 1599, false], ['ALDI SÜD', 1649, true], ['REWE City', 1749, false]],
  );
  assert.equal(t.best.priceCents, 1599);
  assert.equal(t.current[2].store.address, 'Alexanderplatz 1');
  // Verlauf des besten Preises (ohne München/Netto/Zero/Flasche/uralt): REWE 16,99, dann das
  // REWE-Angebot 14,99, nach Ablauf wieder 16,99, ab Tag -9 kein aktueller Preis (älter als 30 Tage),
  // dann EDEKA 15,99, das bleibt günstiger als Aldi (16,49) und der neue REWE-Preis (17,49).
  assert.deepEqual(t.history.map((h) => [h.priceCents, h.chain]), [[1699, 'rewe'], [1499, 'rewe'], [1699, 'rewe'], [1599, 'edeka']]);
  assert.equal(t.history[0].date, daysAgo(40).slice(0, 10));
  assert.equal(t.history[2].date, daysAgo(13).slice(0, 10));
  assert.equal(t.stats.lowestCents, 1499);
  assert.equal(t.stats.lowestChainName, 'Rewe');
  assert.equal(t.stats.highestCents, 1699);
  assert.ok(t.stats.averageCents > 1499 && t.stats.averageCents < 1699);
  assert.equal(t.stores.length, 3);
  await app.close();
});

test('Preis melden landet über den Importer in prices.db und ist sofort der beste Preis', async () => {
  const { app, call, token } = await setup();
  const { data } = await call('POST', '/api/lists', token, { name: 'Zuhause', location: { label: 'Berlin', ...NEAR } });
  const listId = data.list.id;

  const bad = await call('POST', '/api/tracker/paulaner-spezi/prices', token, { listId, storeOsmId: 'node/1', priceCents: 129 });
  assert.equal(bad.status, 400);
  assert.match(bad.data.error, /ohne Pfand/);
  assert.equal((await call('POST', '/api/tracker/paulaner-spezi/prices', token, { listId, storeOsmId: 'node/77', priceCents: 1399 })).status, 400);

  const ok = await call('POST', '/api/tracker/paulaner-spezi/prices', token, { listId, storeOsmId: 'node/2', priceCents: 1399, isOffer: true });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  // Freitext-Markt (z. B. Getränkemarkt, den OpenStreetMap-Liste nicht kennt)
  const free = await call('POST', '/api/tracker/paulaner-spezi/prices', token, { listId, storeName: 'Getränke Hoffmann', priceCents: 1449 });
  assert.equal(free.status, 201, JSON.stringify(free.data));

  const t = (await call('GET', `/api/tracker/paulaner-spezi?listId=${listId}`, token)).data;
  assert.equal(t.best.priceCents, 1399);
  assert.equal(t.best.store.name, 'ALDI SÜD');
  assert.equal(t.best.source, 'user');
  assert.equal(t.best.isOffer, true);
  assert.ok(t.current.some((c) => c.store.name === 'Getränke Hoffmann' && c.priceCents === 1449));
  await app.close();
});

test('Importer nicht erreichbar: Lesen klappt trotzdem, Melden gibt verständlichen Fehler', async () => {
  const { app, call, token } = await setup({ reportPrice: createImporterReport('http://127.0.0.1:9') });
  await call('POST', '/api/lists', token, { name: 'Zuhause', location: { label: 'Berlin', ...NEAR } });
  assert.equal((await call('GET', '/api/tracker/paulaner-spezi', token)).status, 200);
  const res = await call('POST', '/api/tracker/paulaner-spezi/prices', token, { storeOsmId: 'node/1', priceCents: 1599 });
  assert.equal(res.status, 502);
  assert.match(res.data.error, /importer/);
  await app.close();
});

test('OpenStreetMap down und noch keine prices.db: leerer Tracker statt Fehler', async () => {
  const { app, call, token } = await setup({ fetchStores: async () => { throw new Error('Overpass 504'); }, pricesDbPath: join(dir, 'fehlt.db') });
  await call('POST', '/api/lists', token, { name: 'Zuhause', location: { label: 'Berlin', ...NEAR } });
  const res = await call('GET', '/api/tracker/paulaner-spezi', token);
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.best, null);
  assert.deepEqual(res.data.history, []);
  assert.equal(res.data.pricesAvailable, false);
  await app.close();
});
