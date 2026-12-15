import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildApp } from '../src/app.js';
import { matchScore, normName } from '../src/suggestions/index.js';

let app;
let base;
let dir;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'spaepp-sugg-'));
  const pricesDbPath = join(dir, 'prices.db');
  // Minimaler Ausschnitt des Importer-Schemas (importer/src/db.js)
  const pdb = new DatabaseSync(pricesDbPath);
  pdb.exec(`
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_norm TEXT NOT NULL, brand TEXT);
    CREATE TABLE prices (id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL);
  `);
  const ins = pdb.prepare('INSERT INTO products (name, name_norm, brand) VALUES (?, ?, ?)');
  for (const [name, brand] of [
    ['Milch 3,5% 1 l', 'Milsani'],
    ['Haferdrink Barista', 'Oatly'],
    ['Vollmilch 1,5 l', 'Weihenstephan'],
    ['Müsli Schoko', null],
  ]) ins.run(name, normName(name), brand);
  pdb.exec('INSERT INTO prices (product_id) VALUES (1), (1), (3)');
  pdb.close();

  app = buildApp({ registrationCode: 'X', pricesDbPath });
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${app.server.address().port}`;
});

after(async () => {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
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
    body: { name, email: `${name}@test.de`, password: 'geheim123', registrationCode: 'X' },
  });
  return r.data;
}

test('matchScore prefers prefix over word start over substring', () => {
  assert.equal(matchScore('milch', 'milch'), 4);
  assert.equal(matchScore('milch 3 5 1 l', 'milch'), 3);
  assert.equal(matchScore('frische milch', 'milch'), 2);
  assert.equal(matchScore('vollmilch', 'milch'), 1);
  assert.equal(matchScore('butter', 'milch'), 0);
  assert.equal(normName('Müsli'), 'muesli');
});

test('suggestions: own history first, then products, skip open items, respect membership', async () => {
  const anna = await register('anna');
  const ben = await register('ben');
  const list = (await call('POST', '/api/lists', { token: anna.token, body: { name: 'Woche' } })).data.list;
  const other = (await call('POST', '/api/lists', { token: anna.token, body: { name: 'Party' } })).data.list;

  // Früher gekauft: zweimal "Milch" (abgehakt), einmal "Mineralwasser"
  for (const [name, quantity] of [['Milch', '2 l'], ['Milch', '1 l'], ['Mineralwasser', '6 Fl.']]) {
    const { item } = (await call('POST', `/api/lists/${other.id}/items`, { token: anna.token, body: { name, quantity } })).data;
    await call('PATCH', `/api/items/${item.id}`, { token: anna.token, body: { checked: true } });
  }

  let r = await call('GET', `/api/suggestions?q=mi&listId=${list.id}`, { token: anna.token });
  assert.equal(r.status, 200);
  const names = r.data.suggestions.map((s) => s.name);
  assert.deepEqual(names.slice(0, 2), ['Milch', 'Mineralwasser']);
  assert.equal(r.data.suggestions[0].source, 'history');
  assert.equal(r.data.suggestions[0].quantity, '1 l'); // zuletzt benutzte Menge
  assert.equal(r.data.suggestions[0].timesUsed, 2);
  assert.ok(names.includes('Milch 3,5% 1 l'));
  assert.equal(r.data.suggestions.find((s) => s.name === 'Milch 3,5% 1 l').source, 'product');

  // Umlaute und Wortmitte: "musli" findet "Müsli Schoko", "milch" findet "Vollmilch"
  r = await call('GET', `/api/suggestions?q=müs`, { token: anna.token });
  assert.deepEqual(r.data.suggestions.map((s) => s.name), ['Müsli Schoko']);
  r = await call('GET', `/api/suggestions?q=milch`, { token: anna.token });
  assert.ok(r.data.suggestions.some((s) => s.name === 'Vollmilch 1,5 l'));

  // Steht "Milch" schon offen auf der Liste, wird es nicht nochmal vorgeschlagen
  await call('POST', `/api/lists/${list.id}/items`, { token: anna.token, body: { name: 'milch' } });
  r = await call('GET', `/api/suggestions?q=mi&listId=${list.id}`, { token: anna.token });
  assert.ok(!r.data.suggestions.some((s) => normName(s.name) === 'milch'));

  // Ben sieht Annas Historie nicht und darf ihre Liste nicht abfragen
  r = await call('GET', `/api/suggestions?q=mineral`, { token: ben.token });
  assert.deepEqual(r.data.suggestions, []);
  r = await call('GET', `/api/suggestions?q=mi&listId=${list.id}`, { token: ben.token });
  assert.equal(r.status, 404);

  // Leere Eingabe, ohne Anmeldung
  r = await call('GET', `/api/suggestions?q=`, { token: anna.token });
  assert.deepEqual(r.data.suggestions, []);
  r = await call('GET', `/api/suggestions?q=mi`);
  assert.equal(r.status, 401);
});

test('suggestions work without a prices.db', async () => {
  const solo = buildApp({ registrationCode: null, pricesDbPath: join(dir, 'gibt-es-nicht.db') });
  const res = await solo.inject({ method: 'POST', url: '/api/auth/register', payload: { name: 'z', email: 'z@t.de', password: 'geheim123' } });
  const { token } = res.json();
  const r = await solo.inject({ method: 'GET', url: '/api/suggestions?q=mi', headers: { authorization: `Bearer ${token}` } });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.json().suggestions, []);
  await solo.close();
});
