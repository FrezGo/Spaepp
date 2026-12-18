import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { openDb } from './db.js';
import { storesRoutes } from './stores/index.js';
import { suggestionsRoutes } from './suggestions/index.js';
import { compareRoutes } from './compare/index.js';
import { offersRoutes } from './offers/index.js';
import { trackerRoutes } from './tracker/index.js';
import { alertsRoutes } from './alerts/index.js';
import { recurringRoutes } from './recurring/index.js';
import { barcodeRoutes } from './barcode/index.js';
import { createCategorizer, ensureListMemorySchema, listMemoryRoutes, rememberProduct, rememberedCategory, trashItem, validCategory } from './listmemory/index.js';
import { hashPassword, verifyPassword, newToken, newId, newInviteCode } from './auth.js';

const INVITE_DAYS = 7;
const INVITE_MAX_DAYS = 365;
// Stored for invites that never expire (column is NOT NULL); reported to clients as expiresAt: null.
const INVITE_NEVER = '9999-12-31T23:59:59.999Z';

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function str(value, field, { max = 200, optional = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return null;
    throw httpError(400, `${field} fehlt`);
  }
  if (typeof value !== 'string') throw httpError(400, `${field} muss Text sein`);
  const trimmed = value.trim();
  if (!trimmed && !optional) throw httpError(400, `${field} fehlt`);
  if (trimmed.length > max) throw httpError(400, `${field} ist zu lang`);
  return trimmed || null;
}

function parseLocation(loc) {
  if (loc === undefined) return undefined; // not provided: leave unchanged
  if (loc === null) return { label: null, lat: null, lng: null };
  const lat = Number(loc.lat);
  const lng = Number(loc.lng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw httpError(400, 'Breitengrad ungültig');
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) throw httpError(400, 'Längengrad ungültig');
  return { label: str(loc.label, 'Ortsname', { optional: true }), lat, lng };
}

function listRow(row) {
  return {
    id: row.id,
    name: row.name,
    ownerId: row.owner_id,
    location:
      row.location_lat == null
        ? null
        : { label: row.location_label, lat: row.location_lat, lng: row.location_lng },
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

function itemRow(row) {
  return {
    id: row.id,
    listId: row.list_id,
    name: row.name,
    quantity: row.quantity,
    checked: !!row.checked,
    position: row.position,
    createdBy: row.created_by,
    checkedBy: row.checked_by ?? null,
    checkedAt: row.checked_at ?? null,
    updatedAt: row.updated_at,
    category: row.category ?? null,
  };
}

export function buildApp({ dbPath = ':memory:', registrationCode = null, logger = false, webDir = null, fetchStores, lookupPrices, browseOffers, reportPrice, lookupBarcode, pricesDbPath = null, alertCheckEveryMs = 0 } = {}) {
  const db = openDb(dbPath);
  ensureListMemorySchema(db);
  const categorize = createCategorizer();
  const app = Fastify({ logger, trustProxy: true });

  app.register(cors, { origin: true });
  app.register(websocket);

  // ---------- realtime hub ----------
  // userId -> Set<socket>
  const sockets = new Map();

  function memberIds(listId) {
    return db.prepare('SELECT user_id FROM list_members WHERE list_id = ?').all(listId).map((r) => r.user_id);
  }

  function pushToUsers(userIds, message) {
    const payload = JSON.stringify(message);
    for (const uid of userIds) {
      for (const socket of sockets.get(uid) ?? []) {
        if (socket.readyState === 1) socket.send(payload);
      }
    }
  }

  function broadcast(listId, message, extraUserIds = []) {
    pushToUsers(new Set([...memberIds(listId), ...extraUserIds]), { ...message, listId });
  }

  // ---------- auth helpers ----------
  function userFromToken(token) {
    if (!token) return null;
    return db
      .prepare('SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?')
      .get(token) ?? null;
  }

  function requireUser(req) {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const user = userFromToken(token);
    if (!user) throw httpError(401, 'Nicht angemeldet');
    return user;
  }

  function requireMember(listId, userId) {
    const list = db.prepare('SELECT * FROM lists WHERE id = ?').get(listId);
    if (!list) throw httpError(404, 'Liste nicht gefunden');
    const member = db.prepare('SELECT 1 FROM list_members WHERE list_id = ? AND user_id = ?').get(listId, userId);
    if (!member) throw httpError(404, 'Liste nicht gefunden');
    return list;
  }

  // Shared with feature modules (prices, stores): app.requireUser(req), app.requireMember(listId, userId), app.db
  app.decorate('db', db);
  app.decorate('requireUser', requireUser);
  app.decorate('requireMember', requireMember);
  app.decorate('pushToUsers', pushToUsers);
  app.decorate('priceAlerts', { check: async () => 0 });

  // Supermärkte im Umkreis (OpenStreetMap), siehe src/stores/
  app.register(storesRoutes, { fetchStores });
  // Preisvergleich: günstigster einzelner Markt für die offene Liste, siehe src/compare/
  app.register(compareRoutes, { fetchStores, lookupPrices, pricesDbPath });
  // Angebote im Umkreis stöbern, siehe src/offers/
  app.register(offersRoutes, { fetchStores, browseOffers, pricesDbPath });
  // Preis-Tracker (Kasten Paulaner Spezi), siehe src/tracker/
  app.register(trackerRoutes, { fetchStores, pricesDbPath, reportPrice });
  // Preisalarm für beliebige Produkte, siehe src/alerts/
  app.register(alertsRoutes, { fetchStores, pricesDbPath, checkEveryMs: alertCheckEveryMs });
  // Wiederkehrende Artikel (Kaufrhythmus + Angebote), siehe src/recurring/
  app.register(recurringRoutes, { fetchStores, lookupPrices, pricesDbPath });
  // Barcode-Scanner: Strichcode -> Produktname (prices.db, Open Food Facts), siehe src/barcode/
  app.register(barcodeRoutes, { pricesDbPath, lookupOnline: lookupBarcode });

  // Autovervollständigung beim Eintippen von Artikeln, siehe src/suggestions/
  app.register(suggestionsRoutes, { pricesDbPath });
  // Kategorien, gemerkte eigene Produkte, Papierkorb (letzte 5 gelöschte), siehe src/listmemory/
  app.register(listMemoryRoutes, {
    restore: (list, row, user) => {
      const item = insertItem(list, user, { name: row.name, quantity: row.quantity, category: row.category });
      broadcast(list.id, { type: 'trash.changed' });
      return item;
    },
  });

  function touchList(listId) {
    db.prepare("UPDATE lists SET updated_at = datetime('now') WHERE id = ?").run(listId);
  }

  function createSession(userId) {
    const token = newToken();
    db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, userId);
    return token;
  }

  // ---------- routes ----------
  app.get('/api/health', async () => ({ ok: true }));

  app.post('/api/auth/register', async (req) => {
    const body = req.body ?? {};
    if (registrationCode && body.registrationCode !== registrationCode) {
      throw httpError(403, 'Registrierungscode falsch');
    }
    const email = str(body.email, 'E-Mail', { max: 200 }).toLowerCase();
    const name = str(body.name, 'Name', { max: 80 });
    const password = body.password;
    if (typeof password !== 'string' || password.length < 8) throw httpError(400, 'Passwort braucht mindestens 8 Zeichen');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw httpError(409, 'E-Mail ist schon registriert');
    const id = newId();
    db.prepare('INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, ?, ?)').run(id, email, name, hashPassword(password));
    return { token: createSession(id), user: { id, email, name } };
  });

  app.post('/api/auth/login', async (req) => {
    const body = req.body ?? {};
    const email = str(body.email, 'E-Mail').toLowerCase();
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!row || typeof body.password !== 'string' || !verifyPassword(body.password, row.password_hash)) {
      throw httpError(401, 'E-Mail oder Passwort falsch');
    }
    return { token: createSession(row.id), user: { id: row.id, email: row.email, name: row.name } };
  });

  app.post('/api/auth/logout', async (req) => {
    requireUser(req);
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.headers.authorization.slice(7));
    return { ok: true };
  });

  app.get('/api/me', async (req) => ({ user: requireUser(req) }));

  // Lists
  app.get('/api/lists', async (req) => {
    const user = requireUser(req);
    const rows = db
      .prepare(
        `SELECT l.* FROM lists l JOIN list_members m ON m.list_id = l.id
         WHERE m.user_id = ? ORDER BY l.updated_at DESC`,
      )
      .all(user.id);
    return { lists: rows.map(listRow) };
  });

  app.post('/api/lists', async (req, reply) => {
    const user = requireUser(req);
    const body = req.body ?? {};
    const name = str(body.name, 'Name', { max: 80 });
    const loc = parseLocation(body.location) ?? { label: null, lat: null, lng: null };
    const id = newId();
    db.prepare(
      'INSERT INTO lists (id, name, owner_id, location_label, location_lat, location_lng) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(id, name, user.id, loc.label, loc.lat, loc.lng);
    db.prepare('INSERT INTO list_members (list_id, user_id) VALUES (?, ?)').run(id, user.id);
    const list = listRow(db.prepare('SELECT * FROM lists WHERE id = ?').get(id));
    broadcast(id, { type: 'list.updated', list });
    reply.code(201);
    return { list };
  });

  app.get('/api/lists/:id', async (req) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    const members = db
      .prepare(
        `SELECT u.id, u.name FROM list_members m JOIN users u ON u.id = m.user_id
         WHERE m.list_id = ? ORDER BY m.joined_at`,
      )
      .all(list.id);
    const items = db.prepare('SELECT * FROM items WHERE list_id = ? ORDER BY checked, position, created_at').all(list.id);
    return { list: listRow(list), members, items: items.map(itemRow) };
  });

  app.patch('/api/lists/:id', async (req) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    const body = req.body ?? {};
    const name = body.name === undefined ? list.name : str(body.name, 'Name', { max: 80 });
    const loc = parseLocation(body.location);
    db.prepare(
      `UPDATE lists SET name = ?, location_label = ?, location_lat = ?, location_lng = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(
      name,
      loc ? loc.label : list.location_label,
      loc ? loc.lat : list.location_lat,
      loc ? loc.lng : list.location_lng,
      list.id,
    );
    const updated = listRow(db.prepare('SELECT * FROM lists WHERE id = ?').get(list.id));
    broadcast(list.id, { type: 'list.updated', list: updated });
    return { list: updated };
  });

  app.delete('/api/lists/:id', async (req) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    if (list.owner_id !== user.id) throw httpError(403, 'Nur der Ersteller kann die Liste löschen');
    const members = memberIds(list.id);
    db.prepare('DELETE FROM lists WHERE id = ?').run(list.id);
    pushToUsers(members, { type: 'list.deleted', listId: list.id });
    return { ok: true };
  });

  // Members & invites
  app.post('/api/lists/:id/invites', async (req) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    // days: whole number of days (1–365), null for an invite that never expires; missing means 7.
    const days = (req.body ?? {}).days === undefined ? INVITE_DAYS : req.body.days;
    if (days !== null && (!Number.isInteger(days) || days < 1 || days > INVITE_MAX_DAYS)) {
      throw httpError(400, `Gültigkeit muss zwischen 1 und ${INVITE_MAX_DAYS} Tagen liegen`);
    }
    const code = newInviteCode();
    const expiresAt = days === null ? null : new Date(Date.now() + days * 86400_000).toISOString();
    db.prepare('INSERT INTO invites (code, list_id, created_by, expires_at) VALUES (?, ?, ?, ?)').run(code, list.id, user.id, expiresAt ?? INVITE_NEVER);
    return { code, expiresAt };
  });

  app.post('/api/invites/:code/accept', async (req) => {
    const user = requireUser(req);
    const code = String(req.params.code).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const invite = db.prepare('SELECT * FROM invites WHERE code = ?').get(code);
    if (!invite || new Date(invite.expires_at) < new Date()) throw httpError(404, 'Einladung ungültig oder abgelaufen');
    db.prepare('INSERT OR IGNORE INTO list_members (list_id, user_id) VALUES (?, ?)').run(invite.list_id, user.id);
    touchList(invite.list_id);
    const list = listRow(db.prepare('SELECT * FROM lists WHERE id = ?').get(invite.list_id));
    broadcast(list.id, { type: 'members.changed' });
    return { list };
  });

  app.delete('/api/lists/:id/members/:userId', async (req) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    const target = req.params.userId;
    if (target !== user.id && list.owner_id !== user.id) throw httpError(403, 'Nur der Ersteller kann andere entfernen');
    if (target === list.owner_id) throw httpError(400, 'Der Ersteller kann die Liste nicht verlassen, nur löschen');
    db.prepare('DELETE FROM list_members WHERE list_id = ? AND user_id = ?').run(list.id, target);
    broadcast(list.id, { type: 'members.changed' });
    pushToUsers([target], { type: 'list.deleted', listId: list.id });
    return { ok: true };
  });

  // Items
  app.post('/api/lists/:id/items', async (req, reply) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    const body = req.body ?? {};
    const name = str(body.name, 'Produkt', { max: 120 });
    const quantity = str(body.quantity, 'Menge', { max: 40, optional: true });
    const item = insertItem(list, user, { name, quantity, category: body.category });
    reply.code(201);
    return { item };
  });

  // Kategorie: ausdrücklich gewählt > zuletzt für dieses Produkt gemerkt > aus dem Katalog erraten.
  function pickCategory(userId, name, requested) {
    if (requested !== undefined) return validCategory(requested);
    const remembered = rememberedCategory(db, userId, name);
    return remembered ? remembered.category : categorize(name);
  }

  function insertItem(list, user, { name, quantity, category }) {
    const cat = pickCategory(user.id, name, category);
    const { maxPos } = db.prepare('SELECT COALESCE(MAX(position), 0) AS maxPos FROM items WHERE list_id = ?').get(list.id);
    const id = newId();
    db.prepare('INSERT INTO items (id, list_id, name, quantity, position, created_by, category) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      id, list.id, name, quantity, maxPos + 1, user.id, cat,
    );
    rememberProduct(db, user.id, { name, quantity, category: cat });
    touchList(list.id);
    const item = itemRow(db.prepare('SELECT * FROM items WHERE id = ?').get(id));
    broadcast(list.id, { type: 'item.upserted', item });
    return item;
  }

  function loadItemForUser(itemId, userId) {
    const item = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw httpError(404, 'Eintrag nicht gefunden');
    requireMember(item.list_id, userId);
    return item;
  }

  app.patch('/api/items/:id', async (req) => {
    const user = requireUser(req);
    const item = loadItemForUser(req.params.id, user.id);
    const body = req.body ?? {};
    const name = body.name === undefined ? item.name : str(body.name, 'Produkt', { max: 120 });
    const quantity = body.quantity === undefined ? item.quantity : str(body.quantity, 'Menge', { max: 40, optional: true });
    const checked = body.checked === undefined ? item.checked : body.checked ? 1 : 0;
    let category = item.category;
    if (body.category !== undefined) category = validCategory(body.category);
    else if (name !== item.name) category = pickCategory(user.id, name, undefined);
    // Merken, wer abgehakt hat, damit die anderen „abgehakt von …“ sehen.
    const changed = checked !== item.checked;
    const checkedBy = !checked ? null : changed ? user.id : item.checked_by;
    db.prepare(
      `UPDATE items SET name = ?, quantity = ?, checked = ?, category = ?, checked_by = ?,
         checked_at = CASE WHEN ? THEN (CASE WHEN ? THEN datetime('now') ELSE NULL END) ELSE checked_at END,
         updated_at = datetime('now') WHERE id = ?`,
    ).run(name, quantity, checked, category, checkedBy, changed ? 1 : 0, checked, item.id);
    // Selbst gewählte Kategorie oder neuer Name merken, damit es beim nächsten Mal passt.
    if (body.category !== undefined || name !== item.name) {
      rememberProduct(db, user.id, { name, quantity, category }, { countUse: name !== item.name });
    }
    touchList(item.list_id);
    const updated = itemRow(db.prepare('SELECT * FROM items WHERE id = ?').get(item.id));
    broadcast(item.list_id, { type: 'item.upserted', item: updated });
    return { item: updated };
  });

  app.delete('/api/items/:id', async (req) => {
    const user = requireUser(req);
    const item = loadItemForUser(req.params.id, user.id);
    trashItem(db, item, user.id);
    db.prepare('DELETE FROM items WHERE id = ?').run(item.id);
    touchList(item.list_id);
    broadcast(item.list_id, { type: 'item.deleted', itemId: item.id });
    broadcast(item.list_id, { type: 'trash.changed' });
    return { ok: true };
  });

  // Address search via OpenStreetMap Nominatim (max. 1 request/s per their usage policy).
  let lastGeocode = 0;
  app.get('/api/geocode', async (req) => {
    requireUser(req);
    const q = str(req.query.q, 'Suche', { max: 200 });
    const wait = lastGeocode + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastGeocode = Date.now();
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=de&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Spaepp/0.1 (private shopping list app)' } });
    if (!res.ok) throw httpError(502, 'Adresssuche gerade nicht erreichbar');
    const data = await res.json();
    return {
      results: data.map((r) => ({ label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) })),
    };
  });

  // Realtime updates over WebSocket (works through a cloudflared tunnel).
  app.register(async (scope) => {
    scope.get('/api/ws', { websocket: true }, (socket, req) => {
      const user = userFromToken(req.query.token);
      if (!user) {
        socket.close(4401, 'unauthorized');
        return;
      }
      if (!sockets.has(user.id)) sockets.set(user.id, new Set());
      sockets.get(user.id).add(socket);
      socket.send(JSON.stringify({ type: 'hello', userId: user.id }));
      // Die App fragt nach dem Aufwachen „ping“, um eine tote Verbindung schnell zu erkennen.
      socket.on('message', (raw) => {
        if (String(raw) === 'ping' && socket.readyState === 1) socket.send(JSON.stringify({ type: 'pong' }));
      });
      // Keep the connection alive through proxies that drop idle connections.
      const ping = setInterval(() => socket.readyState === 1 && socket.ping(), 30_000);
      socket.on('close', () => {
        clearInterval(ping);
        sockets.get(user.id)?.delete(socket);
      });
    });
  });

  // Desktop access: the web build of the app is served from the same address.
  if (webDir && existsSync(webDir)) {
    app.register(fastifyStatic, { root: webDir, wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api/')) return reply.sendFile('index.html');
      reply.code(404).send({ error: 'Nicht gefunden' });
    });
  }

  app.setErrorHandler((err, req, reply) => {
    const status = err.statusCode ?? 500;
    if (status >= 500) req.log.error(err);
    // Fehler mit bewusst gesetztem Status (z. B. 502 "nicht erreichbar") zeigen ihren Text, alles andere nur "Serverfehler".
    reply.code(status).send({ error: err.statusCode && status !== 500 ? err.message : 'Serverfehler' });
  });

  app.addHook('onClose', async () => db.close());

  return app;
}
