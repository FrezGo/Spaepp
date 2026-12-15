import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { compareStores } from '../src/compare/index.js';

const STORES = [
  { id: 'osm:node/1', osmId: 'node/1', name: 'REWE City', chain: 'rewe', chainName: 'Rewe', distanceKm: 0.5 },
  { id: 'osm:node/2', osmId: 'node/2', name: 'ALDI SÜD', chain: 'aldi-sued', chainName: 'Aldi Süd', distanceKm: 1.2 },
  { id: 'osm:node/3', osmId: 'node/3', name: 'REWE Markt', chain: 'rewe', chainName: 'Rewe', distanceKm: 3 },
  { id: 'osm:node/4', osmId: 'node/4', name: 'Bioladen', chain: null, distanceKm: 0.3 },
];

const p = (chain, priceCents, extra = {}) => ({
  product: { name: extra.name ?? 'X' },
  chain,
  store: extra.osmId ? { osmId: extra.osmId } : null,
  chainWide: !extra.osmId,
  priceCents,
  isOffer: !!extra.isOffer,
  source: extra.source ?? 'test',
  observedAt: '2026-12-15T00:00:00Z',
});

test('picks store price before chain price before other branch, ranks by coverage then total', () => {
  const items = [
    { id: 'i1', name: 'Milch', quantity: null },
    { id: 'i2', name: 'Butter', quantity: null },
  ];
  const results = {
    Milch: { prices: [p('aldi-sued', 99), p('rewe', 129, { osmId: 'node/1' }), p('rewe', 119, { osmId: 'node/3' })] },
    Butter: { prices: [p('rewe', 239), p('rewe', 199, { osmId: 'node/3', isOffer: true })] },
  };
  const out = compareStores(STORES, items, results);

  assert.equal(out.storesWithoutPrices, 1); // Bioladen: unknown chain
  assert.deepEqual(out.stores.map((s) => s.store.osmId), ['node/3', 'node/1', 'node/2']);

  const [rewe3, rewe1, aldi] = out.stores;
  assert.equal(rewe3.totalCents, 119 + 199);
  assert.equal(rewe3.priced[0].price.match, 'store');
  assert.equal(rewe3.priced[1].price.isOffer, true);
  // REWE City: own milk price, butter from chain-wide price (not the other branch's offer)
  assert.equal(rewe1.totalCents, 129 + 239);
  assert.equal(rewe1.priced[1].price.match, 'chain');
  // Aldi has only milk -> ranked last despite lowest total
  assert.equal(aldi.pricedCount, 1);
  assert.deepEqual(aldi.missing.map((m) => m.name), ['Butter']);
});

test('estimate from another branch of the same chain is used and marked', () => {
  const out = compareStores(STORES.slice(0, 1), [{ id: 'i1', name: 'Brot', quantity: null }], {
    Brot: { prices: [p('rewe', 249, { osmId: 'node/3' })] },
  });
  assert.equal(out.stores[0].priced[0].price.match, 'branch');
});

test('GET /api/lists/:id/compare end to end with fake stores and prices', async () => {
  let lookedUp;
  const app = buildApp({
    fetchStores: async () => [
      { id: 'osm:node/1', osmId: 'node/1', name: 'REWE City', chain: 'rewe', chainName: 'Rewe', lat: 52.521, lng: 13.406 },
      { id: 'osm:node/2', osmId: 'node/2', name: 'ALDI SÜD', chain: 'aldi-sued', chainName: 'Aldi Süd', lat: 52.53, lng: 13.41 },
    ],
    lookupPrices: async (terms, near, radiusKm) => {
      lookedUp = { terms, near, radiusKm };
      return { Milch: { prices: [p('aldi-sued', 99), p('rewe', 129)] } };
    },
  });
  await app.ready();
  const call = async (method, url, token, body) => {
    const res = await app.inject({ method, url, headers: token ? { authorization: `Bearer ${token}` } : {}, payload: body });
    return { status: res.statusCode, data: res.json() };
  };
  const { data: reg } = await call('POST', '/api/auth/register', null, { name: 'A', email: 'a@t.de', password: 'geheim123' });
  const { data: noLoc } = await call('POST', '/api/lists', reg.token, { name: 'Ohne' });
  assert.equal((await call('GET', `/api/lists/${noLoc.list.id}/compare`, reg.token)).status, 409);

  const { data: created } = await call('POST', '/api/lists', reg.token, { name: 'L', location: { label: 'x', lat: 52.52, lng: 13.405 } });
  const id = created.list.id;
  await call('POST', `/api/lists/${id}/items`, reg.token, { name: 'Milch' });
  const { data: done } = await call('POST', `/api/lists/${id}/items`, reg.token, { name: 'Erledigt' });
  await call('PATCH', `/api/items/${done.item.id}`, reg.token, { checked: true });

  const res = await call('GET', `/api/lists/${id}/compare`, reg.token);
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.deepEqual(lookedUp.terms, ['Milch']); // checked items are ignored
  assert.equal(res.data.stores[0].store.chain, 'aldi-sued');
  assert.equal(res.data.stores[0].totalCents, 99);
  assert.equal(res.data.storesTotal, 2);
  await app.close();
});
