// Preisalarm für beliebige Produkte: Treffer im Umkreis, Wunschpreis, Anstupsen über WebSocket.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app.js';
import { nameMatches, queryTokens, evaluate } from '../src/alerts/index.js';
import { openPricesDb } from '../../importer/src/db.js';
import { createStore } from '../../importer/src/store.js';
import { readAppData } from '../../importer/src/appdata.js';

const NEAR = { lat: 52.52, lng: 13.405 };
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

let dir;
let pricesDbPath;
let store;
let rewe;
let coffee;

before(() => {
  dir = mkdtempSync(join(tmpdir(), 'spaepp-alerts-'));
  pricesDbPath = join(dir, 'prices.db');
  store = createStore(openPricesDb(pricesDbPath));
  coffee = store.upsertProduct({ ean: '4000000000001', name: 'Jacobs Krönung Kaffee gemahlen', quantityValue: 500, quantityUnit: 'g' });
  const beans = store.upsertProduct({ ean: '4000000000002', name: 'Tchibo Feine Milde Kaffee ganze Bohne', quantityValue: 1000, quantityUnit: 'g' });
  const rice = store.upsertProduct({ ean: '4000000000003', name: 'Reis Langkorn', quantityValue: 1000, quantityUnit: 'g' });
  const ice = store.upsertProduct({ ean: '4000000000004', name: 'Eis Vanille', quantityValue: 900, quantityUnit: 'ml' });
  rewe = store.upsertStore({ chain: 'rewe', externalId: 'osm:node/1', osmId: 'node/1', name: 'REWE City', lat: 52.521, lon: 13.406 });
  const far = store.upsertStore({ chain: 'lidl', externalId: 'osm:node/9', osmId: 'node/9', name: 'Lidl München', lat: 48.137, lon: 11.575 });
  let ref = 0;
  const add = (productId, storeId, chain, priceCents, observedAt, extra = {}) =>
    store.addPrice({ productId, storeId, chain, priceCents, source: 'openprices', sourceRef: String(++ref), observedAt, ...extra });

  add(coffee, rewe, 'rewe', 699, daysAgo(2));
  add(beans, null, 'aldi-sued', 1299, daysAgo(1)); // kettenweit, Aldi hat einen Markt im Umkreis
  add(coffee, null, 'netto', 399, daysAgo(1)); // kettenweit, aber kein Netto im Umkreis
  add(coffee, far, 'lidl', 299, daysAgo(1)); // zu weit weg
  add(coffee, rewe, 'rewe', 199, daysAgo(90)); // zu alt
  add(rice, rewe, 'rewe', 189, daysAgo(1));
  add(ice, rewe, 'rewe', 249, daysAgo(1));
});

after(() => rmSync(dir, { recursive: true, force: true }));

const OSM_STORES = async () => [
  { id: 'osm:node/1', osmId: 'node/1', name: 'REWE City', chain: 'rewe', chainName: 'Rewe', lat: 52.521, lng: 13.406, address: 'Alexanderplatz 1' },
  { id: 'osm:node/2', osmId: 'node/2', name: 'ALDI SÜD', chain: 'aldi-sued', chainName: 'Aldi Süd', lat: 52.53, lng: 13.41, address: null },
];

async function setup(opts = {}) {
  const app = buildApp({ fetchStores: OSM_STORES, pricesDbPath, ...opts });
  await app.ready();
  const call = async (method, url, token, body) => {
    const res = await app.inject({ method, url, headers: token ? { authorization: `Bearer ${token}` } : {}, payload: body });
    return { status: res.statusCode, data: res.json() };
  };
  const { data: reg } = await call('POST', '/api/auth/register', null, { name: 'A', email: 'a@t.de', password: 'geheim123' });
  return { app, call, token: reg.token };
}

test('nameMatches: Wortanfänge, keine Teilwörter mitten im Wort', () => {
  assert.equal(nameMatches('Jacobs Krönung Kaffee', queryTokens('kaffee')), true);
  assert.equal(nameMatches('Röstkaffee mild', queryTokens('Kaffee')), true);
  assert.equal(nameMatches('Reis Langkorn', queryTokens('Eis')), false);
  assert.equal(nameMatches('Eis Vanille', queryTokens('eis')), true);
  assert.equal(nameMatches('Jacobs Krönung Kaffee', queryTokens('krönung kaffee')), true);
  assert.equal(nameMatches('Jacobs Krönung Kaffee', queryTokens('tchibo kaffee')), false);
});

test('evaluate: Treffer nur bis zum Wunschpreis, Schlüssel ändert sich mit dem Preis', () => {
  const p = (priceCents) => ({ priceCents, chain: 'rewe', store: { name: 'REWE', allBranches: false }, validTo: null });
  const alert = { id: 'a1', target_cents: 500 };
  assert.equal(evaluate(alert, [p(599)]).hit, null);
  const hit = evaluate(alert, [p(499), p(599)]).hit;
  assert.equal(hit.priceCents, 499);
  assert.notEqual(hit.key, evaluate(alert, [p(450)]).hit.key);
  assert.equal(evaluate(alert, []).best, null);
});

test('ohne Liste mit Standort: Hinweis statt Alarm', async () => {
  const { app, call, token } = await setup();
  const res = await call('POST', '/api/alerts', token, { query: 'Kaffee', targetCents: 500 });
  assert.equal(res.status, 409);
  assert.match(res.data.error, /Liste mit Standort/);
  assert.equal((await call('GET', '/api/alerts', null)).status, 401);
  await app.close();
});

test('Vorschau, anlegen, Treffer, ändern, pausieren, löschen', async () => {
  const { app, call, token } = await setup();
  await call('POST', '/api/lists', token, { name: 'Zuhause', location: { label: 'Berlin', ...NEAR } });

  const preview = await call('GET', '/api/alerts/preview?q=Kaffee', token);
  assert.equal(preview.status, 200, JSON.stringify(preview.data));
  assert.deepEqual(
    preview.data.prices.map((p) => [p.store.name, p.priceCents, p.store.allBranches]),
    [['REWE City', 699, false], ['Aldi Süd', 1299, true]],
  );
  assert.equal(preview.data.prices[0].quantity, '500 g');

  // Falsche Eingaben
  assert.equal((await call('POST', '/api/alerts', token, { query: '', targetCents: 500 })).status, 400);
  assert.equal((await call('POST', '/api/alerts', token, { query: 'Kaffee', targetCents: 0 })).status, 400);
  assert.equal((await call('POST', '/api/alerts', token, { query: 'Kaffee', targetCents: 4.5 })).status, 400);

  const created = await call('POST', '/api/alerts', token, { query: 'Kaffee', targetCents: 500 });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const a = created.data.alert;
  assert.equal(a.best.priceCents, 699);
  assert.equal(a.hit, null);
  assert.equal(a.location.label, 'Berlin');

  const eis = await call('POST', '/api/alerts', token, { query: 'Eis', targetCents: 300 });
  assert.equal(eis.data.alert.hit.priceCents, 249);
  assert.equal(eis.data.alert.hit.productName, 'Eis Vanille', 'Reis zählt nicht als Eis');
  assert.ok(eis.data.alert.hit.key);

  const raised = await call('PATCH', `/api/alerts/${a.id}`, token, { targetCents: 700 });
  assert.equal(raised.data.alert.hit.priceCents, 699);

  const paused = await call('PATCH', `/api/alerts/${a.id}`, token, { active: false });
  assert.equal(paused.data.alert.active, false);
  assert.equal(paused.data.alert.hit, null, 'pausierte Alarme melden nichts');

  const all = await call('GET', '/api/alerts', token);
  assert.deepEqual(all.data.alerts.map((x) => x.query), ['Eis', 'Kaffee']);
  assert.equal(all.data.lists.length, 1);

  // Fremde sehen fremde Alarme nicht
  const { data: other } = await call('POST', '/api/auth/register', null, { name: 'B', email: 'b@t.de', password: 'geheim123' });
  assert.equal((await call('DELETE', `/api/alerts/${a.id}`, other.token)).status, 404);
  assert.equal((await call('GET', '/api/alerts', other.token)).data.alerts.length, 0);

  assert.equal((await call('DELETE', `/api/alerts/${a.id}`, token)).status, 200);
  assert.equal((await call('GET', '/api/alerts', token)).data.alerts.length, 1);
  await app.close();
});

test('Prüfung im Hintergrund stupst nur bei neuem Treffer an', async () => {
  const { app, call, token } = await setup();
  await call('POST', '/api/lists', token, { name: 'Zuhause', location: { label: 'Berlin', ...NEAR } });
  await call('POST', '/api/alerts', token, { query: 'Jacobs Kaffee', targetCents: 600 });
  assert.equal(await app.priceAlerts.check(), 0, 'noch kein Treffer');

  store.addPrice({ productId: coffee, storeId: rewe, chain: 'rewe', priceCents: 549, isOffer: true, validTo: inDays(5), source: 'openprices', sourceRef: 'angebot-1', observedAt: new Date().toISOString() });
  assert.equal(await app.priceAlerts.check(), 1, 'neuer Treffer');
  assert.equal(await app.priceAlerts.check(), 0, 'derselbe Treffer nicht nochmal');
  const { data } = await call('GET', '/api/alerts', token);
  assert.equal(data.alerts[0].hit.priceCents, 549);
  assert.equal(data.alerts[0].hit.isOffer, true);
  await app.close();
});

test('Importer sucht Alarm-Begriffe mit', async () => {
  const appDbPath = join(dir, 'spaepp.db');
  const { app, call, token } = await setup({ dbPath: appDbPath });
  await call('POST', '/api/lists', token, { name: 'Zuhause', location: { label: 'Berlin', ...NEAR } });
  await call('POST', '/api/alerts', token, { query: 'Haribo Goldbären', targetCents: 99 });
  assert.deepEqual(readAppData(appDbPath).alertTerms, ['Haribo Goldbären']);
  await app.close();
});
