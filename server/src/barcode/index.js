// Barcode-Scanner: GET /api/barcode/:code
//
// Die App scannt den Strichcode (EAN-13, EAN-8, UPC) einer Packung und fragt hier nach,
// welches Produkt das ist. Reihenfolge:
//  1. prices.db des Importers (nur lesend): Produkte aus Open Prices haben ihre EAN schon
//  2. Open Food Facts (Lebensmittel), bei keinem Treffer Open Beauty Facts und
//     Open Products Facts (Drogerie, Haushalt). Alle frei nutzbar (ODbL).
//
// Der Server fragt statt der App, weil Open Food Facts einen eigenen User-Agent verlangt
// (geht im Browser nicht) und so jeder Code nur einmal pro Tag abgefragt wird.

import { openPricesDbReadOnly } from '../suggestions/index.js';

const USER_AGENT = 'Spaepp/1.0 (private shopping list app)';
const FIELDS = 'code,product_name,product_name_de,generic_name_de,generic_name,brands,quantity,image_front_small_url,image_small_url';
const SOURCES = [
  { id: 'openfoodfacts', host: 'https://world.openfoodfacts.org' },
  { id: 'openbeautyfacts', host: 'https://world.openbeautyfacts.org' },
  { id: 'openproductsfacts', host: 'https://world.openproductsfacts.org' },
];
const CACHE_MS = 24 * 60 * 60 * 1000;
const MISS_CACHE_MS = 60 * 60 * 1000;
const CACHE_MAX = 2000;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/** Prüfziffer von EAN-8, UPC-A (12), EAN-13 und GTIN-14 stimmt? */
export function isValidGtin(code) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop();
  let sum = 0;
  // Von rechts: abwechselnd ×3 und ×1
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = 4 - w) sum += digits[i] * w;
  return (10 - (sum % 10)) % 10 === check;
}

/** UPC-E (8 Stellen, kurze US-Form) zur vollen UPC-A ausschreiben. */
export function expandUpcE(code) {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [n, a, b, c, d, e, f, check] = code;
  let body;
  if (f <= '2') body = `${a}${b}${f}0000${c}${d}${e}`;
  else if (f === '3') body = `${a}${b}${c}00000${d}${e}`;
  else if (f === '4') body = `${a}${b}${c}${d}00000${e}`;
  else body = `${a}${b}${c}${d}${e}0000${f}`;
  return `${n}${body}${check}`;
}

/** Nur Ziffern behalten; ein UPC-E, das kein gültiges EAN-8 ist, wird zur UPC-A. */
export function cleanCode(raw) {
  const code = String(raw ?? '').replace(/\D/g, '');
  if (code.length === 8 && !isValidGtin(code)) {
    const upcA = expandUpcE(code);
    if (upcA && isValidGtin(upcA)) return upcA;
  }
  return code;
}

function firstBrand(brands) {
  return String(brands ?? '').split(',')[0].trim() || null;
}

/** Name für die Einkaufsliste: Marke + Produktname, ohne die Marke doppelt zu nennen. */
export function listName(name, brand) {
  const n = String(name ?? '').replace(/\s+/g, ' ').trim();
  const b = String(brand ?? '').trim();
  if (!n) return b || null;
  if (!b || n.toLowerCase().includes(b.toLowerCase())) return n;
  return `${b} ${n}`;
}

/** Antwort von Open Food Facts & Co. in unser Format bringen. null = unbekannt. */
export function fromOpenFoodFacts(data, source) {
  const p = data?.product;
  if (!p || (data.status !== 1 && data.status !== 'success' && data.status !== undefined)) return null;
  const name = p.product_name_de || p.product_name || p.generic_name_de || p.generic_name || '';
  const brand = firstBrand(p.brands);
  const display = listName(name, brand);
  if (!display) return null;
  return {
    name: display,
    productName: name.trim() || null,
    brand,
    size: String(p.quantity ?? '').trim() || null,
    imageUrl: p.image_front_small_url || p.image_small_url || null,
    source,
  };
}

async function fetchJson(url, timeoutMs) {
  const res = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Standard-Nachschlagen im Netz: erst Open Food Facts, dann die Schwester-Datenbanken parallel. */
export async function lookupOpenFacts(code, { timeoutMs = 6000 } = {}) {
  const one = async ({ id, host }) => {
    const data = await fetchJson(`${host}/api/v2/product/${code}.json?fields=${FIELDS}`, timeoutMs);
    return data ? fromOpenFoodFacts(data, id) : null;
  };
  let foodError = null;
  try {
    const food = await one(SOURCES[0]);
    if (food) return food;
  } catch (err) {
    foodError = err;
  }
  const rest = await Promise.allSettled(SOURCES.slice(1).map(one));
  for (const r of rest) if (r.status === 'fulfilled' && r.value) return r.value;
  if (foodError || rest.every((r) => r.status === 'rejected')) {
    const why = foodError ?? rest.find((r) => r.status === 'rejected')?.reason;
    throw new Error(`Produktdatenbank nicht erreichbar: ${why?.cause?.code ?? why?.message ?? why}`);
  }
  return null;
}

export function createBarcodeLookup({ pricesDbPath, lookupOnline = lookupOpenFacts }) {
  const cache = new Map();
  let pricesDb = null;
  let triedAt = 0;

  function prices() {
    if (pricesDb || !pricesDbPath) return pricesDb;
    if (Date.now() - triedAt < 60_000) return null;
    triedAt = Date.now();
    pricesDb = openPricesDbReadOnly(pricesDbPath);
    return pricesDb;
  }

  function fromPricesDb(code) {
    const pdb = prices();
    if (!pdb) return null;
    try {
      // Open Prices speichert EAN-13; ein UPC-A (12 Stellen) ist dieselbe Nummer mit führender 0.
      const variants = [...new Set([code, code.padStart(13, '0'), code.replace(/^0+(?=\d{12}$)/, '')])];
      const row = pdb
        .prepare(`SELECT name, brand, quantity_value, quantity_unit FROM products WHERE ean IN (${variants.map(() => '?').join(',')}) LIMIT 1`)
        .get(...variants);
      if (!row) return null;
      const size = row.quantity_value ? `${String(row.quantity_value).replace('.', ',')} ${row.quantity_unit ?? ''}`.trim() : null;
      return { name: listName(row.name, row.brand), productName: row.name, brand: row.brand ?? null, size, imageUrl: null, source: 'prices' };
    } catch {
      return null;
    }
  }

  return async function lookup(code) {
    const hit = cache.get(code);
    if (hit && hit.until > Date.now()) return hit.product;

    let product = fromPricesDb(code);
    // Bild und deutscher Name kommen von Open Food Facts; prices.db reicht, wenn das Netz hakt.
    try {
      product = (await lookupOnline(code)) ?? product;
    } catch (err) {
      if (!product) throw err;
    }

    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
    cache.set(code, { product, until: Date.now() + (product ? CACHE_MS : MISS_CACHE_MS) });
    return product;
  };
}

export async function barcodeRoutes(app, { pricesDbPath, lookupOnline } = {}) {
  const lookup = createBarcodeLookup({ pricesDbPath, lookupOnline });

  app.get('/api/barcode/:code', async (req) => {
    app.requireUser(req);
    const code = cleanCode(req.params.code);
    if (!isValidGtin(code)) throw httpError(400, 'Das ist kein gültiger Strichcode.');
    let product;
    try {
      product = await lookup(code);
    } catch (err) {
      // Landet im Dockge-Log: so sieht man, warum Open Food Facts nicht antwortet.
      req.log.warn({ code, err: err.message }, 'Strichcode-Suche fehlgeschlagen');
      throw httpError(502, 'Die Produktdatenbank ist gerade nicht erreichbar. Bitte gleich nochmal scannen.');
    }
    return { code, found: !!product, product: product ?? null };
  });
}
