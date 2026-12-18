import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { analyzePurchases, pickOffers } from '../src/recurring/index.js';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-17T12:00:00Z');
const ago = (days) => NOW - days * DAY;
const buy = (name, days, quantity = null) => ({ name, quantity, boughtAt: ago(days) });

test('erkennt den Rhythmus und meldet fällige Artikel', () => {
  const purchases = [
    buy('Milch', 21), buy('Milch', 14), buy('Milch', 7, '2 l'), // alle 7 Tage, zuletzt vor 7 Tagen -> fällig
    buy('Kaffee', 30), buy('Kaffee', 16), buy('kaffee', 2), // alle 14 Tage, zuletzt vor 2 -> nicht fällig
    buy('Brot', 3), // nur einmal gekauft
  ];
  const out = analyzePurchases(purchases, { now: NOW });
  const milk = out.find((a) => a.key === 'milch');
  assert.equal(milk.intervalDays, 7);
  assert.equal(milk.daysSince, 7);
  assert.equal(milk.due, true);
  assert.equal(milk.quantity, '2 l');
  assert.equal(milk.timesBought, 3);

  const coffee = out.find((a) => a.key === 'kaffee');
  assert.equal(coffee.intervalDays, 14);
  assert.equal(coffee.due, false);
  assert.equal(coffee.dueInDays, 12);
  assert.equal(coffee.name, 'kaffee'); // zuletzt benutzte Schreibweise

  assert.equal(out.find((a) => a.key === 'brot'), undefined);
  assert.equal(out[0].key, 'milch'); // Fällige zuerst
});

test('ein Tag vorher gilt schon als fällig, mehrere Käufe am selben Tag zählen einmal', () => {
  const out = analyzePurchases(
    [buy('Eier', 20), buy('Eier', 20), buy('Eier', 13), buy('Eier', 6)],
    { now: NOW },
  );
  assert.equal(out[0].timesBought, 3);
  assert.equal(out[0].intervalDays, 7);
  assert.equal(out[0].dueInDays, 1);
  assert.equal(out[0].due, true);
});

test('offene Artikel, ausgeblendete und längst vergessene werden nicht vorgeschlagen', () => {
  const purchases = [
    buy('Milch', 21), buy('Milch', 14), buy('Milch', 7),
    buy('Butter', 21), buy('Butter', 14), buy('Butter', 7),
    buy('Senf', 200), buy('Senf', 190), buy('Senf', 180),
  ];
  const out = analyzePurchases(purchases, {
    now: NOW,
    openNames: ['milch'],
    dismissed: new Map([['butter', NOW + DAY]]),
  });
  assert.deepEqual(out, []);
  // Ausblendung abgelaufen -> wieder da
  const later = analyzePurchases(purchases, { now: NOW, dismissed: new Map([['butter', NOW - 1]]), openNames: ['milch'] });
  assert.deepEqual(later.map((a) => a.key), ['butter']);
});

test('pickOffers nimmt das günstigste Angebot, kettenweit nur mit Markt im Umkreis', () => {
  const results = {
    Kaffee: {
      prices: [
        { product: { name: 'Röstkaffee' }, chain: 'rewe', store: { name: 'REWE City' }, chainWide: false, priceCents: 599, regularPriceCents: 799, isOffer: true },
        { product: { name: 'Kaffee Gold' }, chain: 'aldi-nord', store: null, chainWide: true, priceCents: 399, isOffer: true },
        { product: { name: 'Kaffee' }, chain: 'lidl', store: null, chainWide: true, priceCents: 299, isOffer: false },
      ],
    },
    Milch: { prices: [{ product: { name: 'Milch' }, chain: 'rewe', priceCents: 99, isOffer: false }] },
  };
  const offers = pickOffers(results, [{ chain: 'rewe' }]);
  assert.equal(offers.size, 1);
  const k = offers.get('Kaffee');
  assert.equal(k.priceCents, 599);
  assert.equal(k.discountPercent, 25);
  assert.equal(k.storeName, 'REWE City');
  // Ohne Marktliste (Marktsuche ausgefallen) zählt auch das kettenweite Angebot
  assert.equal(pickOffers(results, null).get('Kaffee').priceCents, 399);
});

// ---------- über die API ----------

let app;
let base;
let token;
let listId;
const lookups = [];

before(async () => {
  app = buildApp({
    fetchStores: async () => [{ id: 'osm:node/1', osmId: 'node/1', name: 'REWE City', chain: 'rewe', lat: 52.52, lng: 13.405 }],
    lookupPrices: async (terms) => {
      lookups.push(terms);
      return Object.fromEntries(
        terms.map((t) => [
          t,
          {
            prices:
              t === 'Kaffee'
                ? [{ product: { name: 'Röstkaffee' }, chain: 'rewe', store: { name: 'REWE City' }, chainWide: false, priceCents: 499, regularPriceCents: 699, isOffer: true }]
                : [],
          },
        ]),
      );
    },
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${app.server.address().port}`;
  const reg = await call('POST', '/api/auth/register', { body: { name: 'mia', email: 'mia@test.de', password: 'geheim123' } });
  token = reg.data.token;
  listId = (await call('POST', '/api/lists', { body: { name: 'Wocheneinkauf', location: { label: 'Zuhause', lat: 52.52, lng: 13.405 } } })).data.list.id;
});

after(() => app.close());

async function call(method, path, { body, auth = true } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(auth && token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

async function addAndCheck(name) {
  const { item } = (await call('POST', `/api/lists/${listId}/items`, { body: { name } })).data;
  await call('PATCH', `/api/items/${item.id}`, { body: { checked: true } });
  return item;
}

// Käufe in die Vergangenheit verschieben (Tests können nicht eine Woche warten).
function backdate(name, days) {
  app.db
    .prepare(
      `UPDATE purchases SET bought_at = datetime('now', ?)
        WHERE id = (SELECT id FROM purchases WHERE name = ? AND bought_at >= datetime('now', '-1 hour') ORDER BY id LIMIT 1)`,
    )
    .run(`-${days} days`, name);
}

test('Abhaken zeichnet Käufe auf, versehentliches Abhaken nicht', async () => {
  const item = await addAndCheck('Butter');
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM purchases WHERE name = 'Butter'").get().n, 1);
  await call('PATCH', `/api/items/${item.id}`, { body: { checked: false } });
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM purchases WHERE name = 'Butter'").get().n, 0);
  // Name ändern, ohne abzuhaken, zählt nicht
  await call('PATCH', `/api/items/${item.id}`, { body: { name: 'Butter mild' } });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM purchases').get().n, 0);
  await call('DELETE', `/api/items/${item.id}`);
});

test('GET /recurring schlägt fällige Artikel und Angebote vor', async () => {
  for (const d of [21, 14, 7]) {
    await addAndCheck('Milch');
    backdate('Milch', d);
  }
  for (const d of [20, 10]) {
    await addAndCheck('Kaffee');
    backdate('Kaffee', d);
  }
  const r = await call('GET', `/api/lists/${listId}/recurring`);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const byKey = Object.fromEntries(r.data.suggestions.map((s) => [s.key, s]));
  assert.equal(byKey.milch.reason, 'due');
  assert.equal(byKey.milch.intervalDays, 7);
  assert.equal(byKey.milch.offer, null);
  // Kaffee: erst zweimal gekauft, kein Rhythmus, aber im Angebot
  assert.equal(byKey.kaffee.reason, 'offer');
  assert.equal(byKey.kaffee.offer.priceCents, 499);
  assert.equal(byKey.kaffee.offer.discountPercent, 29);

  // Steht Milch wieder offen auf der Liste, wird sie nicht mehr vorgeschlagen
  const { item } = (await call('POST', `/api/lists/${listId}/items`, { body: { name: 'milch' } })).data;
  const r2 = await call('GET', `/api/lists/${listId}/recurring`);
  assert.deepEqual(r2.data.suggestions.map((s) => s.key), ['kaffee']);
  await call('DELETE', `/api/items/${item.id}`);
});

test('"Nicht jetzt" blendet einen Vorschlag bis zur nächsten Runde aus', async () => {
  const r = await call('POST', `/api/lists/${listId}/recurring/dismiss`, { body: { key: 'Milch' } });
  assert.equal(r.status, 200);
  const days = (Date.parse(r.data.until) - Date.now()) / DAY;
  assert.ok(days > 6.9 && days < 7.1, String(days));
  const after = await call('GET', `/api/lists/${listId}/recurring`);
  assert.ok(!after.data.suggestions.some((s) => s.key === 'milch'));
  assert.equal((await call('POST', `/api/lists/${listId}/recurring/dismiss`, { body: {} })).status, 400);
});

test('Preisdienst aus: Vorschläge kommen trotzdem, nur ohne Angebot', async () => {
  const app2 = buildApp({ fetchStores: async () => [], lookupPrices: async () => { throw new Error('down'); } });
  await app2.ready();
  const reg = await app2.inject({ method: 'POST', url: '/api/auth/register', payload: { name: 'a', email: 'a@t.de', password: 'geheim123' } });
  const auth = { authorization: `Bearer ${reg.json().token}` };
  const list = (await app2.inject({ method: 'POST', url: '/api/lists', headers: auth, payload: { name: 'L', location: { lat: 52.5, lng: 13.4 } } })).json().list;
  for (const d of [14, 7, 0]) {
    const it = (await app2.inject({ method: 'POST', url: `/api/lists/${list.id}/items`, headers: auth, payload: { name: 'Eier' } })).json().item;
    await app2.inject({ method: 'PATCH', url: `/api/items/${it.id}`, headers: auth, payload: { checked: true } });
    app2.db.prepare("UPDATE purchases SET bought_at = datetime('now', ?) WHERE item_id = ?").run(`-${d + 7} days`, it.id);
  }
  const res = await app2.inject({ method: 'GET', url: `/api/lists/${list.id}/recurring`, headers: auth });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json().suggestions.map((s) => [s.key, s.reason]), [['eier', 'due']]);
  await app2.close();
});

test('fremde Listen sind tabu', async () => {
  const other = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'x', email: 'x@test.de', password: 'geheim123' }),
  }).then((r) => r.json());
  const res = await fetch(`${base}/api/lists/${listId}/recurring`, { headers: { authorization: `Bearer ${other.token}` } });
  assert.equal(res.status, 404);
});
