// Small internal HTTP API (only reachable inside the Docker network, port 8081).
import { createServer } from 'node:http';
import { normName, parseQuantity, chainFromText } from './normalize.js';

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createHttpServer({ store, triggerImport }) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://importer');
      const route = `${req.method} ${url.pathname.replace(/\/+$/, '') || '/'}`;
      let out;
      if (route === 'GET /health') out = { ok: true };
      else if (route === 'GET /status') out = store.status();
      else if (route === 'GET /prices') out = { prices: store.findPrices(queryFromParams(url.searchParams)) };
      else if (route === 'POST /prices') {
        res.statusCode = 201;
        out = addUserPrice(store, await readJson(req));
      } else if (route === 'POST /prices/lookup') out = lookup(store, await readJson(req));
      else if (route === 'POST /offers') out = browse(store, await readJson(req));
      else if (route === 'POST /import/run') {
        const body = await readJson(req);
        triggerImport(body.source ?? null);
        res.statusCode = 202;
        out = { started: true };
      } else throw new HttpError(404, 'Nicht gefunden');
      send(res, res.statusCode || 200, out);
    } catch (e) {
      const status = e.status ?? 500;
      if (status >= 500) console.error(e);
      send(res, status, { error: status >= 500 ? 'Serverfehler' : e.message });
    }
  });
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 1_000_000) throw new HttpError(413, 'Anfrage zu groß');
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Ungültiges JSON');
  }
}

function parseNear(near, radiusKm) {
  if (!near) return { near: null, radiusKm: 10 };
  const [lat, lng] = typeof near === 'string' ? near.split(',').map(Number) : [Number(near.lat), Number(near.lng)];
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new HttpError(400, 'near ungültig (lat,lng)');
  const r = radiusKm == null ? 10 : Number(radiusKm);
  if (!Number.isFinite(r) || r <= 0 || r > 100) throw new HttpError(400, 'radiusKm ungültig');
  return { near: { lat, lng }, radiusKm: r };
}

function queryFromParams(p) {
  const ean = p.get('ean') || null;
  const text = p.get('q') || null;
  if (!ean && !text) throw new HttpError(400, 'ean oder q angeben');
  return {
    ean,
    text,
    chain: p.get('chain') || null,
    ...parseNear(p.get('near'), p.get('radiusKm')),
    limit: Math.min(Number(p.get('limit')) || 100, 500),
  };
}

// For each term: all matching prices nearby, cheapest first, plus the cheapest per chain.
function lookup(store, body) {
  if (!Array.isArray(body.terms) || !body.terms.length) throw new HttpError(400, 'terms fehlt');
  if (body.terms.length > 200) throw new HttpError(400, 'Zu viele Begriffe');
  const { near, radiusKm } = parseNear(body.near, body.radiusKm);
  const results = {};
  for (const term of body.terms) {
    const prices = store.findPrices({ text: String(term), near, radiusKm, limit: 50 });
    const cheapestByChain = {};
    for (const p of prices) if (!cheapestByChain[p.chain]) cheapestByChain[p.chain] = p;
    results[term] = { prices, cheapestByChain };
  }
  return { results };
}

// Everything on offer nearby (or all latest prices with onlyOffers: false), for browsing in the app.
function browse(store, body) {
  const { near, radiusKm } = parseNear(body.near, body.radiusKm);
  if (body.chains != null && (!Array.isArray(body.chains) || body.chains.length > 100)) throw new HttpError(400, 'chains ungültig');
  const chains = body.chains ? body.chains.map(String) : null;
  const text = typeof body.q === 'string' && body.q.trim() ? body.q.slice(0, 100) : null;
  return {
    prices: store.browsePrices({ near, radiusKm, chains, text, onlyOffers: body.onlyOffers !== false, limit: body.limit }),
  };
}

function addUserPrice(store, b) {
  const name = typeof b.productName === 'string' ? b.productName.trim() : '';
  const ean = b.ean ? String(b.ean).replace(/\D/g, '') : null;
  if (!name && !ean) throw new HttpError(400, 'productName oder ean fehlt');
  if (!b.chain && !b.storeName) throw new HttpError(400, 'chain fehlt');
  const priceCents = Number(b.priceCents);
  if (!Number.isInteger(priceCents) || priceCents <= 0 || priceCents > 100_000) throw new HttpError(400, 'priceCents ungültig');
  const chain = chainFromText(b.chain || b.storeName);
  const qty = b.quantity ? parseQuantity(b.quantity) : { value: null, unit: null };

  return store.transaction(() => {
    const productId = store.upsertProduct({
      ean: ean || null,
      sourceKey: ean ? null : `user:${normName(name)}`,
      name: name || `Produkt ${ean}`,
      brand: b.brand || null,
      quantityValue: qty.value,
      quantityUnit: qty.unit,
    });
    let storeId = null;
    if (b.storeOsmId || b.storeName) {
      storeId = store.upsertStore({
        chain,
        externalId: b.storeOsmId ? `osm:${b.storeOsmId}` : `user:${normName(b.storeName)}`,
        osmId: b.storeOsmId || null,
        name: b.storeName || null,
        lat: Number.isFinite(Number(b.storeLat)) && b.storeLat != null ? Number(b.storeLat) : null,
        lon: Number.isFinite(Number(b.storeLng)) && b.storeLng != null ? Number(b.storeLng) : null,
      });
    }
    const id = store.addPrice({
      productId,
      storeId,
      chain,
      priceCents,
      isOffer: !!b.isOffer,
      validTo: b.validTo || null,
      source: 'user',
      sourceRef: null,
      userId: b.userId || null,
      observedAt: b.observedAt || new Date().toISOString(),
    });
    return { id, productId, storeId };
  });
}
