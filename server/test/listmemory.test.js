import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { createCategorizer } from '../src/listmemory/index.js';

let app;
let base;

before(async () => {
  app = buildApp({ registrationCode: 'X' });
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${app.server.address().port}`;
});

after(async () => {
  await app.close();
});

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

async function register(name) {
  const r = await call('POST', '/api/auth/register', {
    body: { name, email: `${name}@lm.de`, password: 'geheim123', registrationCode: 'X' },
  });
  return r.data;
}

async function newList(token) {
  return (await call('POST', '/api/lists', { token, body: { name: 'Wocheneinkauf' } })).data.list;
}

test('Kategorien werden aus dem Katalog erraten', () => {
  const categorize = createCategorizer();
  assert.equal(categorize('Bananen'), 'Obst');
  assert.equal(categorize('Banane'), 'Obst');
  assert.equal(categorize('Bio Vollmilch 3,5%'), 'Milch');
  assert.equal(categorize('Erdbeerjoghurt'), 'Milch');
  assert.equal(categorize('Scharfer Senf'), 'Gewürze & Soßen');
  assert.equal(categorize('Kräuterbutter'), 'Milch');
  assert.equal(categorize('Obst'), 'Obst');
  assert.equal(categorize('Xyzzy-Ding'), null);
});

test('Artikel bekommt Kategorie, selbst gewählte Kategorie wird gemerkt', async () => {
  const { token } = await register('kat');
  const list = await newList(token);
  const a = (await call('POST', `/api/lists/${list.id}/items`, { token, body: { name: 'Äpfel' } })).data.item;
  assert.equal(a.category, 'Obst');

  const own = (await call('POST', `/api/lists/${list.id}/items`, { token, body: { name: 'Omas Wunderpaste', quantity: '1 Glas' } })).data.item;
  assert.equal(own.category, null);
  const changed = (await call('PATCH', `/api/items/${own.id}`, { token, body: { category: 'Gewürze & Soßen' } })).data.item;
  assert.equal(changed.category, 'Gewürze & Soßen');

  // Ungültige Kategorie -> Sonstiges
  const bad = (await call('PATCH', `/api/items/${a.id}`, { token, body: { category: 'Gibtsnicht' } })).data.item;
  assert.equal(bad.category, null);

  // Löschen und neu eintragen: gemerkte Kategorie kommt wieder
  await call('DELETE', `/api/items/${own.id}`, { token });
  const again = (await call('POST', `/api/lists/${list.id}/items`, { token, body: { name: 'omas wunderpaste' } })).data.item;
  assert.equal(again.category, 'Gewürze & Soßen');
});

test('Eigene Produkte bleiben nach dem Löschen in den Vorschlägen, auch für Mitglieder', async () => {
  const owner = await register('merk');
  const friend = await register('merkfreund');
  const list = await newList(owner.token);
  const own = (await call('POST', `/api/lists/${list.id}/items`, { token: owner.token, body: { name: 'Quokka-Kekse', quantity: '2 Pck' } })).data.item;
  await call('DELETE', `/api/items/${own.id}`, { token: owner.token });

  const mine = (await call('GET', '/api/suggestions?q=quokka', { token: owner.token })).data.suggestions;
  assert.equal(mine[0].name, 'Quokka-Kekse');
  assert.equal(mine[0].source, 'history');
  assert.equal(mine[0].quantity, '2 Pck');

  // Fremde sehen es nicht ...
  assert.equal((await call('GET', '/api/suggestions?q=quokka', { token: friend.token })).data.suggestions.length, 0);
  // ... Mitglieder derselben Liste schon
  const { code } = (await call('POST', `/api/lists/${list.id}/invites`, { token: owner.token, body: {} })).data;
  await call('POST', `/api/invites/${code}/accept`, { token: friend.token });
  assert.equal((await call('GET', '/api/suggestions?q=quokka', { token: friend.token })).data.suggestions[0].name, 'Quokka-Kekse');
});

test('Papierkorb: letzte 5 gelöschte Artikel, wiederherstellbar', async () => {
  const { token } = await register('papierkorb');
  const other = await register('papierfremd');
  const list = await newList(token);
  const ids = [];
  for (const name of ['Eins', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Milch']) {
    ids.push((await call('POST', `/api/lists/${list.id}/items`, { token, body: { name, quantity: name === 'Milch' ? '2 l' : null } })).data.item.id);
  }
  for (const id of ids) await call('DELETE', `/api/items/${id}`, { token });

  const { deleted } = (await call('GET', `/api/lists/${list.id}/deleted`, { token })).data;
  assert.deepEqual(deleted.map((d) => d.name), ['Milch', 'Sechs', 'Fünf', 'Vier', 'Drei']);
  assert.equal(deleted[0].category, 'Milch');

  assert.equal((await call('GET', `/api/lists/${list.id}/deleted`, { token: other.token })).status, 404);

  const r = await call('POST', `/api/lists/${list.id}/deleted/${deleted[0].id}/restore`, { token });
  assert.equal(r.status, 201);
  assert.equal(r.data.item.name, 'Milch');
  assert.equal(r.data.item.quantity, '2 l');
  assert.equal(r.data.item.category, 'Milch');
  assert.equal(r.data.item.checked, false);

  // Zweimal geht nicht
  assert.equal((await call('POST', `/api/lists/${list.id}/deleted/${deleted[0].id}/restore`, { token })).status, 404);

  const after = (await call('GET', `/api/lists/${list.id}/deleted`, { token })).data.deleted;
  assert.deepEqual(after.map((d) => d.name), ['Sechs', 'Fünf', 'Vier', 'Drei']);
  const items = (await call('GET', `/api/lists/${list.id}`, { token })).data.items;
  assert.deepEqual(items.map((i) => i.name), ['Milch']);
});
