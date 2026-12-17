// Angebote stöbern bleibt benutzbar, wenn der Importer-Dienst nicht erreichbar ist
// (Log bei Frederick: "getaddrinfo ENOTFOUND importer").
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app.js';
import { createImporterBrowse } from '../src/offers/index.js';
import { browsePricesInDb, createPricesDbReader } from '../src/compare/localPrices.js';
import { openPricesDb } from '../../importer/src/db.js';
import { createStore } from '../../importer/src/store.js';
import { createHttpServer } from '../../importer/src/http.js';

const NEAR = { lat: 52.52, lng: 13.405 };
let dir;
let pricesDbPath;
let importer;
let importerUrl;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'spaepp-offers-'));
  pricesDbPath = join(dir, 'prices.db');
  const store = createStore(openPricesDb(pricesDbPath));
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString();
  const rewe = store.upsertStore({ chain: 'rewe', externalId: 'osm:node/1', osmId: 'node/1', name: 'REWE City', lat: 52.521, lon: 13.406 });
  const far = store.upsertStore({ chain: 'lidl', externalId: 'osm:node/9', osmId: 'node/9', name: 'Lidl München', lat: 48.137, lon: 11.575 });
  let ref = 0;
  const add = (name, chain, storeId, priceCents, extra = {}) => {
    const productId = store.upsertProduct({ sourceKey: `t:${name}`, name, quantityValue: extra.qty ?? null, quantityUnit: extra.qty ? 'g' : null });
    store.addPrice({ productId, storeId, chain, priceCents, regularPriceCents: extra.regular ?? null, isOffer: !!extra.regular, validTo: extra.validTo ?? null, source: 'test', sourceRef: String(ref++), observedAt: extra.observedAt ?? day(0) });
  };
  add('Butter', 'aldi-sued', null, 199, { regular: 239, qty: 250, validTo: day(3).slice(0, 10) });
  add('Kaffee Crema', 'rewe', rewe, 499, { regular: 899 });
  add('Käse Gouda', 'rewe', rewe, 149, { regular: 199 });
  add('Milch', 'rewe', rewe, 109); // kein Angebot
  add('Saft', 'lidl', far, 99, { regular: 149 }); // zu weit weg
  add('Joghurt', 'rewe', rewe, 39, { regular: 59, validTo: '2000-01-01' }); // abgelaufen
  importer = createHttpServer({ store, triggerImport: () => {} });
  await new Promise((r) => importer.listen(0, '127.0.0.1', r));
  importerUrl = `http://127.0.0.1:${importer.address().port}`;
});

after(() => {
  importer?.close();
  rmSync(dir, { recursive: true, force: true });
});

test('Ersatzweg liefert exakt dasselbe wie POST /offers des Importers', async () => {
  const pdb = createPricesDbReader(pricesDbPath)();
  for (const opts of [
    { near: NEAR, radiusKm: 10, q: null, onlyOffers: true },
    { near: NEAR, radiusKm: 10, q: null, onlyOffers: false },
    { near: NEAR, radiusKm: 10, q: 'käse', onlyOffers: true },
    { near: NEAR, radiusKm: 25, q: null, onlyOffers: false },
    { near: NEAR, radiusKm: 100, q: 'saft', onlyOffers: true },
  ]) {
    const viaImporter = await createImporterBrowse(importerUrl)(opts);
    const viaDb = browsePricesInDb(pdb, { near: opts.near, radiusKm: opts.radiusKm, text: opts.q, onlyOffers: opts.onlyOffers, limit: 5000 });
    assert.deepEqual(viaDb, viaImporter, JSON.stringify(opts));
  }
  const names = browsePricesInDb(pdb, { near: NEAR, radiusKm: 10 }).map((p) => p.product.name).sort();
  assert.deepEqual(names, ['Butter', 'Kaffee Crema', 'Käse Gouda']);
});

async function setup(opts) {
  const app = buildApp(opts);
  await app.ready();
  const call = async (method, url, token, body) => {
    const res = await app.inject({ method, url, headers: token ? { authorization: `Bearer ${token}` } : {}, payload: body });
    return { status: res.statusCode, data: res.json() };
  };
  const { data: reg } = await call('POST', '/api/auth/register', null, { name: 'A', email: 'a@t.de', password: 'geheim123' });
  const { data: created } = await call('POST', '/api/lists', reg.token, { name: 'L', location: { label: 'Berlin', ...NEAR } });
  return { app, offers: (qs = '') => call('GET', `/api/lists/${created.list.id}/offers${qs}`, reg.token) };
}

const OSM_STORES = async () => [
  { id: 'osm:node/1', osmId: 'node/1', name: 'REWE City', chain: 'rewe', chainName: 'Rewe', lat: 52.521, lng: 13.406, address: null },
  { id: 'osm:node/2', osmId: 'node/2', name: 'ALDI SÜD', chain: 'aldi-sued', chainName: 'Aldi Süd', lat: 52.53, lng: 13.41, address: null },
];
const UNREACHABLE = async () => {
  throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND importer') });
};

test('Importer erreichbar: Angebote wie gehabt', async () => {
  const { app, offers } = await setup({ fetchStores: OSM_STORES, browseOffers: createImporterBrowse(importerUrl), pricesDbPath });
  const res = await offers();
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.deepEqual(res.data.offers.map((o) => o.name), ['Kaffee Crema', 'Käse Gouda', 'Butter']);
  await app.close();
});

test('ENOTFOUND importer: gleiche Angebote direkt aus prices.db statt Fehler 502', async () => {
  const ok = await setup({ fetchStores: OSM_STORES, browseOffers: createImporterBrowse(importerUrl), pricesDbPath });
  const expected = (await ok.offers('?sort=price')).data;
  await ok.app.close();

  const { app, offers } = await setup({ fetchStores: OSM_STORES, browseOffers: createImporterBrowse('http://importer.invalid:8081'), pricesDbPath });
  const res = await offers('?sort=price');
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.deepEqual(res.data, expected);

  const search = await offers('?q=kaese');
  assert.deepEqual(search.data.offers.map((o) => o.name), ['Käse Gouda']);
  const all = await offers('?all=1&sort=name');
  assert.deepEqual(all.data.offers.map((o) => o.name), ['Butter', 'Kaffee Crema', 'Käse Gouda', 'Milch']);
  await app.close();
});

test('Importer und OpenStreetMap beide weg: Angebote trotzdem, ohne Markt-Abgleich', async () => {
  const { app, offers } = await setup({ fetchStores: async () => { throw new Error('Overpass 504'); }, browseOffers: UNREACHABLE, pricesDbPath });
  const res = await offers();
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.storesStale, true);
  assert.equal(res.data.offers.length, 3);
  await app.close();
});

test('Importer weg und noch keine prices.db: verständlicher Fehler 502', async () => {
  const { app, offers } = await setup({ fetchStores: OSM_STORES, browseOffers: UNREACHABLE, pricesDbPath: join(dir, 'fehlt.db') });
  const res = await offers();
  assert.equal(res.status, 502);
  assert.match(res.data.error, /Läuft der Dienst „importer“/);
  await app.close();
});
