import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openPricesDb } from '../src/db.js';
import { createStore } from '../src/store.js';
import { createHttpServer } from '../src/http.js';
import { runImports, readConfig, STAPLES } from '../src/jobs.js';
import { ASSORTMENT, assortmentSlice } from '../src/assortment.js';
import { parseQuantity, normName, chainFromText } from '../src/normalize.js';
import { importOpenPrices } from '../src/sources/openprices.js';
import { importAldiSued } from '../src/sources/aldi-sued.js';
import { importRewe } from '../src/sources/rewe.js';

const BERLIN = { lat: 52.52, lng: 13.405 };
const newStore = () => createStore(openPricesDb(':memory:'));
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const openPricesPage = {
  items: [
    {
      id: 101,
      product_code: '4061458012345',
      price: 1.19,
      price_is_discounted: false,
      currency: 'EUR',
      date: new Date().toISOString().slice(0, 10),
      product: { code: '4061458012345', product_name: 'Frische Vollmilch 3,5%', brands: 'Milsani', product_quantity: 1000, product_quantity_unit: 'ml' },
      location: { osm_id: 123, osm_type: 'NODE', osm_name: 'Lidl', osm_brand: 'Lidl', osm_lat: '52.521', osm_lon: '13.41', osm_address_city: 'Berlin' },
    },
    {
      id: 102,
      product_code: '4061458012345',
      price: 0.99,
      price_is_discounted: true,
      price_without_discount: 1.29,
      date: new Date().toISOString().slice(0, 10),
      product: { code: '4061458012345', product_name: 'Frische Vollmilch 3,5%' },
      location: { osm_id: 456, osm_type: 'WAY', osm_name: 'REWE City', osm_brand: 'REWE', osm_lat: '48.137', osm_lon: '11.575' },
    },
    { id: 103, category_tag: 'en:bananas', price: 1.5, location: { osm_id: 1 } },
  ],
  total: 3,
  page: 1,
  size: 100,
  pages: 1,
};

const aldiPage = {
  data: [
    { sku: '000000000000123456', name: 'Haltbare Vollmilch', brandName: 'MILSANI', sellingSize: '1', quantityUnit: 'l', price: { amount: 105, amountRelevant: 105, comparison: 105, comparisonDisplay: '1 l = 1,05 €' } },
    { sku: '000000000000654321', name: 'Butter', brandName: 'MILSANI', sellingSize: '250', quantityUnit: 'g', price: { amount: 239, amountRelevant: 199, wasPrice: 239 } },
  ],
};

const rewePage = {
  _embedded: {
    products: [
      {
        id: 'p1',
        productName: 'ja! Vollmilch 3,5% 1l',
        brand: { name: 'ja!' },
        _embedded: { articles: [{ gtin: '4337256000001', _embedded: { listing: { pricing: { currentRetailPrice: 109, grammage: '1l (1 l = 1,09 €)', basePrice: 109 } } } }] },
      },
    ],
  },
};

test('normalize helpers', () => {
  assert.deepEqual(parseQuantity('1,5 l'), { value: 1500, unit: 'ml' });
  assert.deepEqual(parseQuantity('6 x 0,5 l'), { value: 3000, unit: 'ml' });
  assert.deepEqual(parseQuantity('250g'), { value: 250, unit: 'g' });
  assert.deepEqual(parseQuantity('10 Stück'), { value: 10, unit: 'stk' });
  assert.equal(normName('Äpfel  Süß!'), 'aepfel suess');
  assert.equal(chainFromText('ALDI SÜD'), 'aldi-sued');
  assert.equal(chainFromText('REWE City'), 'rewe');
  assert.equal(chainFromText('V-Markt'), 'v-markt');
  assert.equal(chainFromText('Bio Company'), 'bio-company');
});

test('Open Prices import stores products, stores and prices; filters by area', async () => {
  const store = newStore();
  const calls = [];
  const r = await importOpenPrices({ store, areas: [BERLIN], fetchImpl: async (url) => (calls.push(String(url)), json(openPricesPage)) });
  assert.equal(r.imported, 2);
  assert.match(calls[0], /lat=52\.52/);
  assert.match(calls[0], /radius_km=15/);

  const all = store.findPrices({ ean: '4061458012345' });
  assert.equal(all.length, 2);
  assert.equal(all[0].chain, 'rewe');
  assert.equal(all[0].isOffer, true);
  assert.equal(all[0].regularPriceCents, 129);

  const near = store.findPrices({ text: 'vollmilch', near: BERLIN, radiusKm: 10 });
  assert.equal(near.length, 1, 'Munich REWE is outside 10 km of Berlin');
  assert.equal(near[0].chain, 'lidl');
  assert.equal(near[0].store.osmId, 'node/123');
  assert.equal(near[0].product.quantity.value, 1000);

  // Re-import is idempotent.
  await importOpenPrices({ store, areas: [BERLIN], fetchImpl: async () => json(openPricesPage) });
  assert.equal(store.findPrices({ ean: '4061458012345' }).length, 2);
});

test('Aldi Süd import stores chain-wide prices and detects offers', async () => {
  const store = newStore();
  const r = await importAldiSued({ store, terms: ['milch', 'butter'], delayMs: 0, fetchImpl: async () => json(aldiPage) });
  assert.equal(r.imported, 2, 'same SKU from two searches counted once');
  const butter = store.findPrices({ text: 'butter', near: BERLIN });
  assert.equal(butter.length, 1);
  assert.equal(butter[0].chainWide, true);
  assert.equal(butter[0].priceCents, 199);
  assert.equal(butter[0].isOffer, true);
  assert.deepEqual(butter[0].product.quantity, { value: 250, unit: 'g' });
});

test('Aldi Süd import fails loudly when every request fails', async () => {
  const store = newStore();
  const res = await store.run('scraper:aldi-sued', () => importAldiSued({ store, terms: ['milch'], delayMs: 0, fetchImpl: async () => json({}, 403) }));
  assert.equal(res.ok, false);
  assert.equal(store.status().lastRuns[0].ok, false);
});

test('REWE import stores per-market prices with EAN', async () => {
  const store = newStore();
  let cookie;
  const r = await importRewe({
    store,
    terms: ['milch'],
    markets: [{ id: '1940130', lat: 52.5, lon: 13.4 }],
    delayMs: 0,
    fetchImpl: async (url, opts) => ((cookie = opts.headers.Cookie), json(rewePage)),
  });
  assert.equal(r.imported, 1);
  assert.match(decodeURIComponent(cookie), /1940130/);
  const p = store.findPrices({ ean: '4337256000001' })[0];
  assert.equal(p.priceCents, 109);
  assert.equal(p.store.externalId, '1940130');
});

test('runImports reads search terms and areas from the app database', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'spaepp-'));
  const appDbPath = join(dir, 'spaepp.db');
  const app = new DatabaseSync(appDbPath);
  app.exec(`CREATE TABLE lists (id TEXT, location_lat REAL, location_lng REAL);
            CREATE TABLE items (id TEXT, name TEXT, updated_at TEXT);
            INSERT INTO lists VALUES ('l1', 52.52, 13.405);
            INSERT INTO items VALUES ('i1', 'Milch', '2026-01-01'), ('i2', 'milch ', '2026-01-02'), ('i3', 'Butter', '2026-01-01');`);
  app.close();

  const store = newStore();
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(String(url));
    return String(url).includes('openfoodfacts') ? json(openPricesPage) : json(aldiPage);
  };
  const config = readConfig({ APP_DB_PATH: appDbPath, SOURCES: 'openprices,aldi-sued,rewe', ASSORTMENT_PER_RUN: '0' });
  const res = await runImports({ store, config, fetchImpl, log: () => {}, delays: false });
  assert.equal(res.openprices.ok, true);
  assert.equal(res['scraper:aldi-sued'].ok, true);
  assert.match(res['scraper:rewe'].message, /REWE_MARKETS/);
  const aldiUrls = urls.filter((u) => u.includes('aldi'));
  assert.equal(aldiUrls.length, 3, 'Milch deduplicated, Butter and the tracked Paulaner Spezi searched');
  assert.ok(aldiUrls.some((u) => /paulaner/i.test(decodeURIComponent(u))), 'tracked product is always searched');
  assert.ok(urls.some((u) => u.includes('lat=52.52')));
});

test('HTTP API: user prices, search, lookup, status', async () => {
  const store = newStore();
  let triggered = 0;
  const server = createHttpServer({ store, triggerImport: () => triggered++ });
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  try {
    assert.equal((await call('GET', '/health')).body.ok, true);

    const bad = await call('POST', '/prices', { productName: 'Milch', chain: 'Lidl', priceCents: -1 });
    assert.equal(bad.status, 400);

    const created = await call('POST', '/prices', {
      productName: 'Vollmilch 1 l', quantity: '1 l', chain: 'Lidl', storeOsmId: 'node/123', storeName: 'Lidl Hauptstr.',
      storeLat: 52.521, storeLng: 13.41, priceCents: 115, userId: 'u1',
    });
    assert.equal(created.status, 201);
    await call('POST', '/prices', { productName: 'Vollmilch 1 l', chain: 'Edeka', storeName: 'Edeka Weit weg', storeLat: 53.55, storeLng: 9.99, priceCents: 99 });

    const found = await call('GET', '/prices?q=vollmilch&near=52.52,13.405&radiusKm=10');
    assert.equal(found.status, 200);
    assert.equal(found.body.prices.length, 1);
    assert.equal(found.body.prices[0].source, 'user');
    assert.equal(found.body.prices[0].store.osmId, 'node/123');

    const lookup = await call('POST', '/prices/lookup', { terms: ['Vollmilch', 'Kaviar'], near: BERLIN, radiusKm: 10 });
    assert.equal(lookup.body.results.Vollmilch.cheapestByChain.lidl.priceCents, 115);
    assert.equal(lookup.body.results.Kaviar.prices.length, 0);

    assert.equal((await call('GET', '/prices')).status, 400);
    assert.equal((await call('POST', '/import/run', {})).status, 202);
    assert.equal(triggered, 1);
    const status = await call('GET', '/status');
    assert.equal(status.body.prices[0].source, 'user');
  } finally {
    server.close();
  }
});

test('browsePrices: current offers nearby, ended offers and far stores left out', async () => {
  const store = newStore();
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString();
  const add = (name, chain, storeInfo, price, extra = {}) =>
    store.transaction(() => {
      const productId = store.upsertProduct({ sourceKey: `t:${name}`, name });
      const storeId = storeInfo ? store.upsertStore({ chain, externalId: storeInfo.id, osmId: storeInfo.id, name: storeInfo.name, lat: storeInfo.lat, lon: storeInfo.lon }) : null;
      return store.addPrice({ productId, storeId, chain, priceCents: price, source: 'test', sourceRef: `${name}|${chain}|${extra.ref ?? ''}`, observedAt: day(-1), ...extra });
    });
  const near = { id: 'node/1', name: 'Lidl Nah', lat: 52.521, lon: 13.41 };
  const far = { id: 'node/2', name: 'Lidl Fern', lat: 53.55, lon: 9.99 };
  add('Butter', 'aldi-sued', null, 199, { isOffer: true, regularPriceCents: 239 });
  add('Käse', 'lidl', near, 149, { isOffer: true, regularPriceCents: 199, validTo: day(3).slice(0, 10) });
  add('Quark', 'lidl', near, 79, { isOffer: true, validTo: day(-2).slice(0, 10) }); // abgelaufen
  add('Joghurt', 'lidl', far, 49, { isOffer: true });
  add('Milch', 'lidl', near, 109);
  // Angebot von gestern, heute wieder Normalpreis -> kein Angebot mehr
  add('Saft', 'lidl', near, 99, { isOffer: true, observedAt: day(-3), ref: 'a' });
  add('Saft', 'lidl', near, 149, { observedAt: day(0), ref: 'b' });

  const offers = store.browsePrices({ near: BERLIN, radiusKm: 10 });
  assert.deepEqual(offers.map((o) => o.product.name).sort(), ['Butter', 'Käse']);
  const kaese = offers.find((o) => o.product.name === 'Käse');
  assert.equal(kaese.store.osmId, 'node/1');
  assert.ok(kaese.store.distanceKm < 1);
  assert.equal(offers.find((o) => o.product.name === 'Butter').chainWide, true);

  const all = store.browsePrices({ near: BERLIN, radiusKm: 10, onlyOffers: false });
  assert.deepEqual(all.map((o) => o.product.name).sort(), ['Butter', 'Käse', 'Milch', 'Saft']);
  assert.deepEqual(store.browsePrices({ near: BERLIN, chains: ['aldi-sued'] }).map((o) => o.product.name), ['Butter']);
  assert.deepEqual(store.browsePrices({ near: BERLIN, text: 'Käse' }).map((o) => o.product.name), ['Käse']);

  const server = createHttpServer({ store, triggerImport: () => {} });
  await new Promise((r) => server.listen(0, r));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/offers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ near: BERLIN, radiusKm: 10 }),
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).prices.length, 2);
    const bad = await fetch(`http://127.0.0.1:${server.address().port}/offers`, { method: 'POST', body: JSON.stringify({ chains: 'lidl' }) });
    assert.equal(bad.status, 400);
  } finally {
    server.close();
  }
});

test('runImports also searches a rotating slice of the base assortment', async () => {
  const store = newStore();
  const searched = [];
  const fetchImpl = async (url) => {
    const q = new URL(String(url)).searchParams.get('q');
    if (q) searched.push(q);
    return json(aldiPage);
  };
  const config = { ...readConfig({ APP_DB_PATH: '/gibt/es/nicht.db', SOURCES: 'aldi-sued', ASSORTMENT_PER_RUN: '5' }), day: 0 };
  await runImports({ store, config, fetchImpl, log: () => {}, delays: false });
  // Paulaner Spezi (Tracker) zuerst, dann die Grundnahrungsmittel (leere App), dann 5 aus dem Sortiment
  assert.equal(searched[0], 'Paulaner Spezi');
  // Äpfel und Bananen stehen schon in den Grundnahrungsmitteln und werden nicht doppelt gesucht
  assert.deepEqual(searched.slice(-3), ['Birnen', 'Orangen', 'Mandarinen']);
  assert.equal(searched.length, 1 + STAPLES.length + 3);
  assert.equal(new Set(searched.map((s) => s.toLowerCase())).size, searched.length, 'no term twice');

  // Am nächsten Tag kommt der nächste Ausschnitt
  assert.deepEqual(assortmentSlice(5, 1), ASSORTMENT.slice(5, 10));
  assert.equal(assortmentSlice(ASSORTMENT.length + 3, 7).length, ASSORTMENT.length);
  assert.deepEqual(assortmentSlice(0, 3), []);
});
