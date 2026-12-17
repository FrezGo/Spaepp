import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { buildOffers, formatQuantity } from '../src/offers/index.js';

const STORES = [
  { id: 'osm:node/1', osmId: 'node/1', name: 'REWE City', chain: 'rewe', chainName: 'Rewe', address: 'Hauptstr. 1', distanceKm: 0.5, lat: 52.521, lng: 13.406 },
  { id: 'osm:node/2', osmId: 'node/2', name: 'ALDI SÜD', chain: 'aldi-sued', chainName: 'Aldi Süd', distanceKm: 1.2, lat: 52.53, lng: 13.41 },
  { id: 'osm:node/3', osmId: 'node/3', name: 'ALDI SÜD Nord', chain: 'aldi-sued', chainName: 'Aldi Süd', distanceKm: 4, lat: 52.55, lng: 13.41 },
];

let nextId = 1;
const price = (name, chain, priceCents, extra = {}) => ({
  priceId: nextId++,
  product: { name, brand: extra.brand ?? null, quantity: extra.quantity ?? null },
  chain,
  store: extra.osmId ? { osmId: extra.osmId, name: extra.storeName ?? null, distanceKm: extra.distanceKm ?? null } : null,
  chainWide: !extra.osmId,
  priceCents,
  regularPriceCents: extra.regular ?? null,
  isOffer: extra.isOffer ?? !!extra.regular,
  validTo: extra.validTo ?? null,
  source: 'test',
  observedAt: '2026-12-16T00:00:00Z',
});

const PRICES = [
  price('Butter', 'aldi-sued', 199, { regular: 239, quantity: { value: 250, unit: 'g' } }),
  price('Kaffee', 'rewe', 499, { regular: 899, osmId: 'node/1' }),
  price('Käse', 'lidl', 149, { regular: 199 }), // Lidl hat keinen Markt im Umkreis
  price('Milch', 'rewe', 99, { isOffer: true }),
];

test('formatQuantity', () => {
  assert.equal(formatQuantity({ value: 250, unit: 'g' }), '250 g');
  assert.equal(formatQuantity({ value: 1500, unit: 'ml' }), '1,5 l');
  assert.equal(formatQuantity({ value: 6, unit: 'stk' }), '6 Stück');
  assert.equal(formatQuantity(null), null);
});

test('buildOffers: only chains with a store nearby, biggest discount first, facets and paging', () => {
  const out = buildOffers(PRICES, STORES);
  assert.deepEqual(out.offers.map((o) => o.name), ['Kaffee', 'Butter', 'Milch']);
  assert.equal(out.total, 3);
  assert.equal(out.offers[0].discountPercent, 44);
  assert.deepEqual(out.offers[0].store, { name: 'REWE City', address: 'Hauptstr. 1', distanceKm: 0.5, allBranches: false });
  // Aldi-Preis gilt kettenweit: nächster Markt wird angezeigt
  const butter = out.offers[1];
  assert.equal(butter.store.allBranches, true);
  assert.equal(butter.store.distanceKm, 1.2);
  assert.equal(butter.chainName, 'Aldi Süd');
  assert.equal(butter.quantity, '250 g');
  assert.deepEqual(out.chains.map((c) => [c.key, c.count]), [['rewe', 2], ['aldi-sued', 1]]);

  assert.deepEqual(buildOffers(PRICES, STORES, { sort: 'price' }).offers.map((o) => o.name), ['Milch', 'Butter', 'Kaffee']);
  const rewe = buildOffers(PRICES, STORES, { chain: 'rewe' });
  assert.equal(rewe.total, 2);
  assert.equal(rewe.chains.length, 2); // Facetten bleiben vollständig
  const page = buildOffers(PRICES, STORES, { offset: 1, limit: 1 });
  assert.deepEqual(page.offers.map((o) => o.name), ['Butter']);
  assert.equal(page.hasMore, true);
  // Marktsuche ausgefallen: alles zeigen statt nichts
  assert.equal(buildOffers(PRICES, null).total, 4);
});

test('GET /api/lists/:id/offers end to end', async () => {
  let asked = null;
  let failImporter = false;
  const app = buildApp({
    fetchStores: async () => STORES,
    browseOffers: async (args) => {
      asked = args;
      if (failImporter) throw new Error('down');
      return PRICES;
    },
  });
  await app.ready();
  const call = async (url, token) => {
    const res = await app.inject({ method: 'GET', url, headers: token ? { authorization: `Bearer ${token}` } : {} });
    return { status: res.statusCode, data: res.json() };
  };
  const post = async (url, token, payload) =>
    (await app.inject({ method: 'POST', url, headers: token ? { authorization: `Bearer ${token}` } : {}, payload })).json();

  try {
    const reg = await post('/api/auth/register', null, { name: 'A', email: 'a@t.de', password: 'geheim123' });
    const noLoc = await post('/api/lists', reg.token, { name: 'Ohne' });
    assert.equal((await call(`/api/lists/${noLoc.list.id}/offers`, reg.token)).status, 409);
    const { list } = await post('/api/lists', reg.token, { name: 'L', location: { label: 'x', lat: 52.52, lng: 13.405 } });

    assert.equal((await call(`/api/lists/${list.id}/offers`)).status, 401);
    const other = await post('/api/auth/register', null, { name: 'B', email: 'b@t.de', password: 'geheim123' });
    assert.equal((await call(`/api/lists/${list.id}/offers`, other.token)).status, 404);

    const ok = await call(`/api/lists/${list.id}/offers?q=%20kaffee%20&chain=rewe&sort=price`, reg.token);
    assert.equal(ok.status, 200);
    assert.deepEqual(asked, { near: { lat: 52.52, lng: 13.405 }, radiusKm: 10, q: 'kaffee', onlyOffers: true });
    assert.deepEqual(ok.data.offers.map((o) => o.name), ['Milch', 'Kaffee']);
    assert.equal(ok.data.onlyOffers, true);
    assert.equal(ok.data.storesTotal, 3);

    await call(`/api/lists/${list.id}/offers?all=1`, reg.token);
    assert.equal(asked.onlyOffers, false);

    assert.equal((await call(`/api/lists/${list.id}/offers?limit=500`, reg.token)).status, 400);
    assert.equal((await call(`/api/lists/${list.id}/offers?offset=-1`, reg.token)).status, 400);
    assert.equal((await call(`/api/lists/${list.id}/offers?radius=abc`, reg.token)).status, 400);

    failImporter = true;
    const down = await call(`/api/lists/${list.id}/offers`, reg.token);
    assert.equal(down.status, 502);
    assert.match(down.data.error, /Angebote gerade nicht erreichbar/);
  } finally {
    await app.close();
  }
});
