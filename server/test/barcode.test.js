import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildApp } from '../src/app.js';
import { cleanCode, expandUpcE, fromOpenFoodFacts, isValidGtin, listName } from '../src/barcode/index.js';

let app;
let base;
let dir;
let token;
const online = new Map();
let onlineCalls = 0;
let onlineDown = false;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'spaepp-barcode-'));
  const pricesDbPath = join(dir, 'prices.db');
  const pdb = new DatabaseSync(pricesDbPath);
  pdb.exec(`CREATE TABLE products (id INTEGER PRIMARY KEY, ean TEXT UNIQUE, name TEXT NOT NULL, name_norm TEXT NOT NULL,
    brand TEXT, quantity_value REAL, quantity_unit TEXT)`);
  pdb.prepare('INSERT INTO products (ean, name, name_norm, brand, quantity_value, quantity_unit) VALUES (?, ?, ?, ?, ?, ?)')
    .run('4001234567891', 'Haferdrink Barista', 'haferdrink barista', 'Oatly', 1, 'l');
  pdb.close();

  online.set('4006040012344', { name: 'Weihenstephan Frische Vollmilch', productName: 'Frische Vollmilch', brand: 'Weihenstephan', size: '1 l', imageUrl: 'https://img/x.jpg', source: 'openfoodfacts' });
  app = buildApp({
    registrationCode: 'X',
    pricesDbPath,
    lookupBarcode: async (code) => {
      onlineCalls++;
      if (onlineDown) throw new Error('down');
      return online.get(code) ?? null;
    },
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${app.server.address().port}`;
  const r = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Anna', email: 'anna@test.de', password: 'geheim123', registrationCode: 'X' }),
  });
  token = (await r.json()).token;
});

after(async () => {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
});

const get = async (code, auth = true) => {
  const res = await fetch(`${base}/api/barcode/${code}`, { headers: auth ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.status, data: await res.json() };
};

test('Prüfziffer und UPC-E', () => {
  assert.equal(isValidGtin('4006040012344'), true);
  assert.equal(isValidGtin('4006040012345'), false);
  assert.equal(isValidGtin('96385074'), true); // EAN-8
  assert.equal(isValidGtin('036000291452'), true); // UPC-A
  assert.equal(isValidGtin('12345'), false);
  assert.equal(expandUpcE('04252614'), '042100005264');
  assert.equal(cleanCode('04252614'), '042100005264');
  assert.equal(cleanCode(' 4006040-012344 '), '4006040012344');
});

test('Listenname ohne doppelte Marke', () => {
  assert.equal(listName('Frische Vollmilch', 'Weihenstephan'), 'Weihenstephan Frische Vollmilch');
  assert.equal(listName('Nutella', 'Nutella'), 'Nutella');
  assert.equal(listName('', 'Ja!'), 'Ja!');
  assert.equal(listName('', ''), null);
});

test('Open-Food-Facts-Antwort umwandeln', () => {
  const p = fromOpenFoodFacts(
    { status: 1, product: { product_name: 'Milk', product_name_de: 'Milch', brands: 'Milsani, Aldi', quantity: '1 l', image_front_small_url: 'u' } },
    'openfoodfacts',
  );
  assert.deepEqual(p, { name: 'Milsani Milch', productName: 'Milch', brand: 'Milsani', size: '1 l', imageUrl: 'u', source: 'openfoodfacts' });
  assert.equal(fromOpenFoodFacts({ status: 0, status_verbose: 'product not found' }, 'openfoodfacts'), null);
  assert.equal(fromOpenFoodFacts({ status: 1, product: { brands: '' } }, 'openfoodfacts'), null);
});

test('Barcode braucht Anmeldung und gültigen Code', async () => {
  assert.equal((await get('4006040012344', false)).status, 401);
  assert.equal((await get('4006040012345')).status, 400);
});

test('Produkt aus Open Food Facts', async () => {
  const r = await get('4006040012344');
  assert.equal(r.status, 200);
  assert.equal(r.data.found, true);
  assert.equal(r.data.product.name, 'Weihenstephan Frische Vollmilch');
  assert.equal(r.data.product.size, '1 l');
});

test('Zweite Abfrage kommt aus dem Zwischenspeicher', async () => {
  const before = onlineCalls;
  await get('4006040012344');
  assert.equal(onlineCalls, before);
});

test('prices.db hilft, wenn Open Food Facts das Produkt nicht kennt oder ausfällt', async () => {
  onlineDown = true;
  const r = await get('4001234567891');
  onlineDown = false;
  assert.equal(r.status, 200);
  assert.equal(r.data.product.name, 'Oatly Haferdrink Barista');
  assert.equal(r.data.product.size, '1 l');
  assert.equal(r.data.product.source, 'prices');
});

test('Unbekanntes Produkt und Ausfall', async () => {
  const miss = await get('5000000000005');
  assert.equal(miss.status, 200);
  assert.deepEqual(miss.data, { code: '5000000000005', found: false, product: null });
  onlineDown = true;
  const down = await get('4012345678901');
  onlineDown = false;
  assert.equal(down.status, 502);
});
