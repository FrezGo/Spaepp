// Mehr Übersicht auf der Einkaufsliste:
//
//  1. Kategorien: jeder Artikel bekommt eine Kategorie aus dem Grundkatalog
//     (Obst, Gemüse, Milch …). Unbekannte Produkte landen in "Sonstiges" (category = null).
//  2. Eigene Produkte merken: alles, was jemand einträgt, kommt in known_products
//     (Name, zuletzt benutzte Menge, Kategorie). Auch nach dem Löschen von der Liste
//     bleibt es so in der Autovervollständigung, und eine selbst gewählte Kategorie
//     wird beim nächsten Mal wieder benutzt.
//  3. Papierkorb: die letzten 5 gelöschten Artikel pro Liste, zum Wiederherstellen.

import { CATEGORIES, buildCatalogIndex } from '../suggestions/catalog.js';
import { normName } from '../suggestions/index.js';
import { newId } from '../auth.js';

export const TRASH_SIZE = 5;
export const CATEGORY_NAMES = CATEGORIES.map((c) => c.name);

export function ensureListMemorySchema(db) {
  const cols = db.prepare('PRAGMA table_info(items)').all().map((c) => c.name);
  if (!cols.includes('category')) db.exec('ALTER TABLE items ADD COLUMN category TEXT');
  db.exec(`
    CREATE TABLE IF NOT EXISTS known_products (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name_norm TEXT NOT NULL,
      name TEXT NOT NULL,
      quantity TEXT,
      category TEXT,
      times_used INTEGER NOT NULL DEFAULT 1,
      last_used TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, name_norm)
    );

    CREATE TABLE IF NOT EXISTS deleted_items (
      id TEXT PRIMARY KEY,
      list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      quantity TEXT,
      category TEXT,
      deleted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      deleted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
    CREATE INDEX IF NOT EXISTS idx_deleted_list ON deleted_items(list_id, deleted_at);
  `);
}

/** Gültige Kategorie oder null ("Sonstiges"). Groß-/Kleinschreibung egal. */
export function validCategory(value) {
  if (typeof value !== 'string') return null;
  const n = normName(value);
  return CATEGORY_NAMES.find((c) => normName(c) === n) ?? null;
}

/**
 * Ordnet einen frei eingetippten Namen einer Katalog-Kategorie zu.
 * Reihenfolge: ganzer Name, einzelne Wörter, dann Wortende (deutsche Zusammensetzungen:
 * "Vollmilch" -> Milch, "Tomatensoße" -> Soße). Längster Treffer gewinnt.
 */
export function createCategorizer(catalog = buildCatalogIndex()) {
  const byKey = new Map();
  for (const e of catalog) {
    const cat = e.kind === 'category' ? e.name : e.category;
    for (const k of e.keys) if (k && !byKey.has(k)) byKey.set(k, cat);
  }
  const singleWordKeys = [...byKey.keys()].filter((k) => !k.includes(' ') && k.length >= 4).sort((a, b) => b.length - a.length);
  const multiWordKeys = [...byKey.keys()].filter((k) => k.includes(' ')).sort((a, b) => b.length - a.length);

  return function categorize(name) {
    const n = normName(name);
    if (!n) return null;
    if (byKey.has(n)) return byKey.get(n);
    const padded = ` ${n} `;
    for (const k of multiWordKeys) if (padded.includes(` ${k} `)) return byKey.get(k);
    const words = n.split(' ').filter((w) => w.length >= 3 && !/^\d/.test(w));
    let best = null;
    for (const w of words) {
      if (byKey.has(w) && (!best || w.length > best.len)) best = { len: w.length, cat: byKey.get(w) };
    }
    if (best) return best.cat;
    for (const w of words) {
      for (const k of singleWordKeys) {
        if (k.length >= w.length) continue;
        if (w.endsWith(k)) {
          if (!best || k.length > best.len) best = { len: k.length, cat: byKey.get(k) };
          break; // Schlüssel sind nach Länge sortiert, der erste Treffer ist der längste
        }
      }
    }
    return best?.cat ?? null;
  };
}

/** Nutzer, mit denen `userId` mindestens eine Liste teilt (inkl. sich selbst). */
const SHARED_USERS_SQL = `
  SELECT ? AS user_id
  UNION
  SELECT m2.user_id FROM list_members m1 JOIN list_members m2 ON m2.list_id = m1.list_id WHERE m1.user_id = ?`;

/** Gemerkte Produkte von dir und allen, mit denen du Listen teilst. */
export function knownProducts(db, userId) {
  try {
    return db
    .prepare(
      `SELECT name_norm, name, quantity, category, times_used, last_used
         FROM known_products
        WHERE user_id IN (${SHARED_USERS_SQL})
        ORDER BY last_used DESC`,
    )
    .all(userId, userId);
  } catch {
    return []; // Datenbank ohne known_products (z. B. in Einzeltests)
  }
}

/** Kategorie, die du (oder deine Mitbewohner) für dieses Produkt zuletzt benutzt habt. */
export function rememberedCategory(db, userId, name) {
  const row = db
    .prepare(
      `SELECT category FROM known_products
        WHERE name_norm = ? AND user_id IN (${SHARED_USERS_SQL})
        ORDER BY (user_id = ?) DESC, last_used DESC LIMIT 1`,
    )
    .get(normName(name), userId, userId, userId);
  return row ? { category: row.category } : null;
}

export function rememberProduct(db, userId, { name, quantity, category }, { countUse = true } = {}) {
  const n = normName(name);
  if (!n) return;
  db.prepare(
    `INSERT INTO known_products (user_id, name_norm, name, quantity, category, times_used)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, name_norm) DO UPDATE SET
       name = excluded.name,
       quantity = COALESCE(excluded.quantity, known_products.quantity),
       category = excluded.category,
       times_used = known_products.times_used + ?,
       last_used = datetime('now')`,
  ).run(userId, n, name, quantity ?? null, category ?? null, countUse ? 1 : 0, countUse ? 1 : 0);
}

/** Legt einen gelöschten Artikel in den Papierkorb der Liste; älteres fällt raus. */
export function trashItem(db, item, userId) {
  db.prepare('INSERT INTO deleted_items (id, list_id, name, quantity, category, deleted_by) VALUES (?, ?, ?, ?, ?, ?)').run(
    newId(), item.list_id, item.name, item.quantity, item.category ?? null, userId,
  );
  db.prepare(
    `DELETE FROM deleted_items WHERE list_id = ? AND id NOT IN (
       SELECT id FROM deleted_items WHERE list_id = ? ORDER BY deleted_at DESC, rowid DESC LIMIT ?)`,
  ).run(item.list_id, item.list_id, TRASH_SIZE);
}

export function deletedRow(row) {
  return {
    id: row.id,
    listId: row.list_id,
    name: row.name,
    quantity: row.quantity,
    category: row.category,
    deletedBy: row.deleted_by,
    deletedAt: row.deleted_at,
  };
}

export function listTrash(db, listId) {
  return db
    .prepare('SELECT * FROM deleted_items WHERE list_id = ? ORDER BY deleted_at DESC, rowid DESC LIMIT ?')
    .all(listId, TRASH_SIZE)
    .map(deletedRow);
}

/**
 * Routen. `restore` legt den Artikel wieder auf die Liste und kommt aus app.js,
 * damit Position, Broadcast usw. genau wie beim normalen Hinzufügen laufen.
 */
export async function listMemoryRoutes(app, { restore }) {
  const { db } = app;

  app.get('/api/lists/:id/deleted', async (req) => {
    const user = app.requireUser(req);
    const list = app.requireMember(req.params.id, user.id);
    return { deleted: listTrash(db, list.id) };
  });

  app.post('/api/lists/:id/deleted/:deletedId/restore', async (req, reply) => {
    const user = app.requireUser(req);
    const list = app.requireMember(req.params.id, user.id);
    const row = db.prepare('SELECT * FROM deleted_items WHERE id = ? AND list_id = ?').get(req.params.deletedId, list.id);
    if (!row) {
      const err = new Error('Schon wiederhergestellt');
      err.statusCode = 404;
      throw err;
    }
    db.prepare('DELETE FROM deleted_items WHERE id = ?').run(row.id);
    const item = restore(list, row, user);
    reply.code(201);
    return { item };
  });
}
