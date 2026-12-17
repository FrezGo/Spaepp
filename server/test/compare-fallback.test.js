// Preisvergleich bleibt benutzbar, wenn Importer oder OpenStreetMap nicht erreichbar sind.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app.js';
import { createImporterLookup } from '../src/compare/index.js';
import { createPricesDbReader, lookupPricesInDb, storesFromDb } from '../src/compare/localPrices.js';
import { fetchSupermarkets } from '../src/stores/index.js';
// Der echte Importer (gleiches Repo), damit Ersatzweg und Importer nachweislich gleich antworten.
import { openPricesDb } from '../../importer/src/db.js';
import { createStore } from '../../importer/src/store.js';
import { createHttpServer } from '../../importer/src/http.js';

const NEAR = { lat: 52.52, lng: 13.405 };
let dir;
let pricesDbPath;
let importer;
let importerUrl;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'spaepp-compare-'));
  pricesDbPath = join(dir, 'prices.db');
  const store = createStore(openPricesDb(pricesDbPath));
  const now = new Date().toISOString();
  const milk = store.upsertProduct({ ean: '4001', name: 'Vollmilch 3,5%', brand: 'Weide', quantityValue: 1000, quantityUnit: 'ml' });
  const aldiMilk = store.upsertProduct({ sourceKey: 'aldi:milch', name: 'Frische Milch 1,5%', quantityValue: 1000, quantityUnit: 'ml' });
  const apples = store.upsertProduct({ ean: '4002', name: 'Äpfel Elstar', quantityValue: 1000, quantityUnit: 'g' });
  const rewe = store.upsertStore({ chain: 'rewe', externalId: 'osm:node/1', osmId: 'node/1', name: 'REWE City', street: 'Alexanderplatz 1', postcode: '10178', city: 'Berlin', lat: 52.521, lon: 13.406 });
  const far = store.upsertStore({ chain: 'lidl', externalId: 'osm:node/9', osmId: 'node/9', name: 'Lidl weit weg', lat: 48.137, lon: 11.575 });
  store.addPrice({ productId: milk, storeId: rewe, chain: 'rewe', priceCents: 129, source: 'openprices', sourceRef: '1', observedAt: now });
  store.addPrice({ productId: milk, storeId: far, chain: 'lidl', priceCents: 89, source: 'openprices', sourceRef: '2', observedAt: now });
  store.addPrice({ productId: aldiMilk, storeId: null, chain: 'aldi-sued', priceCents: 99, isOffer: true, validTo: '2999-12-31', source: 'aldi-sued', sourceRef: '3', observedAt: now });
  store.addPrice({ productId: apples, storeId: rewe, chain: 'rewe', priceCents: 249, source: 'user', sourceRef: null, observedAt: now });
  // Abgelaufenes Angebot und uralter Preis dürfen nicht auftauchen
  store.addPrice({ productId: milk, storeId: rewe, chain: 'rewe', priceCents: 50, isOffer: true, validTo: '2000-01-01', source: 'openprices', sourceRef: '4', observedAt: now });
  store.addPrice({ productId: apples, storeId: rewe, chain: 'rewe', priceCents: 10, source: 'openprices', sourceRef: '5', observedAt: '2001-01-01T12:00:00.000Z' });

  importer = createHttpServer({ store, triggerImport: () => {} });
  await new Promise((r) => importer.listen(0, '127.0.0.1', r));
  importerUrl = `http://127.0.0.1:${importer.address().port}`;
});

after(() => {
  importer?.close();
  rmSync(dir, { recursive: true, force: true });
});

const TERMS = ['Milch', 'äpfel', 'Brot', 'x', '%'];

test('Ersatzweg liefert exakt dasselbe wie der Importer-Dienst', async () => {
  const viaImporter = await createImporterLookup(importerUrl)(TERMS, NEAR, 10);
  const viaDb = lookupPricesInDb(createPricesDbReader(pricesDbPath)(), TERMS, NEAR, 10);
  assert.deepEqual(viaDb, viaImporter);
  assert.deepEqual(viaDb.Milch.prices.map((p) => p.priceCents), [99, 129]); // Lidl in München ist zu weit weg
  assert.deepEqual(viaDb['äpfel'].prices.map((p) => p.priceCents), [249]);
  assert.deepEqual(viaDb.Brot.prices, []);
  assert.deepEqual(viaDb['%'].prices, []);
});

test('Märkte aus prices.db: nur im Umkreis, mit Kettenname und Adresse', () => {
  const stores = storesFromDb(createPricesDbReader(pricesDbPath)(), { ...NEAR, radiusKm: 10 });
  assert.equal(stores.length, 1);
  assert.deepEqual(stores[0], {
    id: 'osm:node/1', osmId: 'node/1', name: 'REWE City', chain: 'rewe', chainName: 'Rewe', lat: 52.521, lng: 13.406,
    address: 'Alexanderplatz 1, 10178 Berlin', openingHours: null, distanceKm: 0.1,
  });
});

test('createPricesDbReader: fehlende Datei ergibt null statt Fehler', () => {
  assert.equal(createPricesDbReader(join(dir, 'gibt-es-nicht.db'))(), null);
  assert.equal(createPricesDbReader(null)(), null);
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
  const id = created.list.id;
  for (const name of ['Milch', 'Äpfel', 'Brot']) await call('POST', `/api/lists/${id}/items`, reg.token, { name });
  return { app, compare: () => call('GET', `/api/lists/${id}/compare`, reg.token) };
}

const OSM_STORES = async () => [
  { id: 'osm:node/1', osmId: 'node/1', name: 'REWE City', chain: 'rewe', chainName: 'Rewe', lat: 52.521, lng: 13.406, address: null },
  { id: 'osm:node/2', osmId: 'node/2', name: 'ALDI SÜD', chain: 'aldi-sued', chainName: 'Aldi Süd', lat: 52.53, lng: 13.41, address: null },
];

test('mit erreichbarem Importer (echter HTTP-Dienst): Vergleich klappt', async () => {
  const { app, compare } = await setup({ fetchStores: OSM_STORES, lookupPrices: createImporterLookup(importerUrl), pricesDbPath });
  const res = await compare();
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.deepEqual(res.data.stores.map((s) => [s.store.name, s.totalCents, s.pricedCount]), [['REWE City', 129 + 249, 2], ['ALDI SÜD', 99, 1]]);
  await app.close();
});

test('Importer nicht erreichbar (z. B. anderes Docker-Netz): Preise kommen direkt aus prices.db', async () => {
  // Port 9 ist "discard": nichts lauscht dort, die Verbindung wird sofort abgelehnt.
  const { app, compare } = await setup({ fetchStores: OSM_STORES, lookupPrices: createImporterLookup('http://127.0.0.1:9'), pricesDbPath });
  const res = await compare();
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.deepEqual(res.data.stores.map((s) => [s.store.name, s.totalCents]), [['REWE City', 378], ['ALDI SÜD', 99]]);
  assert.equal(res.data.stores[1].priced[0].price.isOffer, true);
  await app.close();
});

test('Importer antwortet mit Fehler: ebenfalls Ersatzweg', async () => {
  const { app, compare } = await setup({
    fetchStores: OSM_STORES,
    lookupPrices: createImporterLookup('http://importer', async () => new Response('kaputt', { status: 500 })),
    pricesDbPath,
  });
  assert.equal((await compare()).status, 200);
  await app.close();
});

test('Importer nicht erreichbar und noch keine prices.db: verständlicher Fehler 502', async () => {
  const { app, compare } = await setup({
    fetchStores: OSM_STORES,
    lookupPrices: async () => { throw new Error('getaddrinfo ENOTFOUND importer'); },
    pricesDbPath: join(dir, 'fehlt.db'),
  });
  const res = await compare();
  assert.equal(res.status, 502);
  assert.match(res.data.error, /Preisdaten gerade nicht erreichbar/);
  await app.close();
});

test('OpenStreetMap down und nichts im Cache: Märkte aus den Preisdaten, als veraltet markiert', async () => {
  const { app, compare } = await setup({
    fetchStores: async () => { throw new Error('Overpass 504'); },
    lookupPrices: createImporterLookup(importerUrl),
    pricesDbPath,
  });
  const res = await compare();
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.storesStale, true);
  assert.equal(res.data.storesTotal, 1);
  assert.equal(res.data.stores[0].store.name, 'REWE City');
  assert.equal(res.data.stores[0].totalCents, 378);
  await app.close();
});

test('OpenStreetMap down und keine Preisdaten: verständlicher Fehler 502', async () => {
  const { app, compare } = await setup({
    fetchStores: async () => { throw new Error('Overpass 504'); },
    lookupPrices: async () => ({}),
  });
  const res = await compare();
  assert.equal(res.status, 502);
  assert.match(res.data.error, /Marktsuche gerade nicht erreichbar/);
  await app.close();
});

test('Overpass: Antwort mit Laufzeitfehler wird verworfen, nächster Server wird gefragt', async () => {
  const urls = [];
  const stores = await fetchSupermarkets(52.52, 13.405, 11_500, {
    endpoints: ['https://a.example/api', 'https://b.example/api', 'https://c.example/api'],
    fetchImpl: async (url, init) => {
      urls.push(url);
      assert.equal(init.headers.Accept, 'application/json');
      assert.match(init.headers['User-Agent'], /^Spaepp\//);
      if (url.includes('a.example')) return Response.json({ elements: [], remark: 'runtime error: Query timed out in "query" at line 3 after 26 seconds.' });
      if (url.includes('b.example')) return new Response('<html>Gateway Timeout</html>', { status: 200, headers: { 'content-type': 'text/html' } });
      return Response.json({ elements: [{ type: 'node', id: 1, lat: 52.521, lon: 13.406, tags: { shop: 'supermarket', name: 'REWE' } }] });
    },
  });
  assert.deepEqual(urls, ['https://a.example/api', 'https://b.example/api', 'https://c.example/api']);
  assert.equal(stores.length, 1);
});

test('Overpass: alle Versuche zusammen bleiben im Zeitlimit', async () => {
  let clock = 0;
  const urls = [];
  await assert.rejects(
    fetchSupermarkets(52.52, 13.405, 11_500, {
      endpoints: ['https://a.example/api', 'https://b.example/api', 'https://c.example/api'],
      totalMs: 45_000,
      now: () => clock,
      fetchImpl: async (url, init) => {
        urls.push(url);
        assert.ok(init.signal instanceof AbortSignal);
        clock += 25_000; // jeder Server hängt bis zum Timeout
        throw new Error('timeout');
      },
    }),
  );
  assert.deepEqual(urls, ['https://a.example/api', 'https://b.example/api']); // der dritte hätte das Limit gesprengt
});
