// Autovervollständigung für Artikel: GET /api/suggestions?q=mil&listId=...
//
// Quellen, in dieser Reihenfolge gewichtet:
//  1. "history": was du oder deine Listen-Mitglieder schon einmal eingetragen habt
//     (häufig und kürzlich benutzt = weiter oben, mit zuletzt benutzter Menge)
//  2. "product": Produktnamen aus der Preis-Datenbank des Importers (prices.db, nur lesend)
//
// Einträge, die auf der aktuellen Liste schon offen stehen, werden nicht vorgeschlagen.

import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const UMLAUTS = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

// Gleiche Normalisierung wie importer/src/normalize.js (name_norm in prices.db).
export function normName(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => UMLAUTS[c])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Wie gut passt `name` zur Eingabe? 0 = gar nicht. Wortanfang schlägt Wortmitte.
export function matchScore(nameNorm, queryNorm) {
  if (!queryNorm) return 0;
  if (nameNorm === queryNorm) return 4;
  if (nameNorm.startsWith(queryNorm)) return 3;
  const words = queryNorm.split(' ');
  const nameWords = nameNorm.split(' ');
  // Jedes eingetippte Wort kommt als Wortanfang vor, z. B. "bio mi" -> "Frische Bio Milch"
  if (words.every((w) => nameWords.some((nw) => nw.startsWith(w)))) return 2;
  if (nameNorm.includes(queryNorm)) return 1; // z. B. "milch" in "vollmilch"
  return 0;
}

function likePattern(queryNorm) {
  return `%${queryNorm.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export function openPricesDbReadOnly(path) {
  if (!path || !existsSync(path)) return null;
  try {
    return new DatabaseSync(path, { readOnly: true });
  } catch {
    return null;
  }
}

export function createSuggester({ db, pricesDbPath }) {
  let pricesDb = null;
  let triedAt = 0;

  // prices.db entsteht erst nach dem ersten Import-Lauf, darum ab und zu erneut versuchen.
  function prices() {
    if (pricesDb || !pricesDbPath) return pricesDb;
    if (Date.now() - triedAt < 60_000) return null;
    triedAt = Date.now();
    pricesDb = openPricesDbReadOnly(pricesDbPath);
    return pricesDb;
  }

  function fromHistory(userId, queryNorm) {
    // Alle Einträge aus Listen, in denen der Nutzer Mitglied ist (auch abgehakte = früher gekauft).
    const rows = db
      .prepare(
        `SELECT i.name, i.quantity, i.updated_at
           FROM items i
           JOIN list_members m ON m.list_id = i.list_id AND m.user_id = ?
          ORDER BY i.updated_at DESC, i.rowid DESC
          LIMIT 5000`,
      )
      .all(userId);
    const byName = new Map();
    for (const r of rows) {
      const norm = normName(r.name);
      const score = matchScore(norm, queryNorm);
      if (!score) continue;
      const entry = byName.get(norm);
      if (entry) entry.count += 1;
      else byName.set(norm, { name: r.name, quantity: r.quantity, count: 1, score, norm, lastUsed: r.updated_at });
    }
    return [...byName.values()];
  }

  function fromProducts(queryNorm, limit) {
    const pdb = prices();
    if (!pdb) return [];
    try {
      const rows = pdb
        .prepare(
          `SELECT p.name, p.name_norm, p.brand, COUNT(pr.id) AS n
             FROM products p
             LEFT JOIN prices pr ON pr.product_id = p.id
            WHERE p.name_norm LIKE ? ESCAPE '\\'
            GROUP BY p.id
            ORDER BY n DESC
            LIMIT 200`,
        )
        .all(likePattern(queryNorm));
      const seen = new Map();
      for (const r of rows) {
        const score = matchScore(r.name_norm, queryNorm);
        if (!score || seen.has(r.name_norm)) continue;
        seen.set(r.name_norm, { name: r.name, brand: r.brand, score, norm: r.name_norm, n: r.n });
      }
      return [...seen.values()]
        .sort((a, b) => b.score - a.score || b.n - a.n || a.name.length - b.name.length)
        .slice(0, limit);
    } catch {
      return []; // Schema noch nicht da o. Ä. – Vorschläge aus der Historie reichen dann
    }
  }

  return function suggest({ userId, query, openNames = [], limit = 8 }) {
    const queryNorm = normName(query);
    if (!queryNorm) return [];
    const onList = new Set(openNames.map(normName));

    const history = fromHistory(userId, queryNorm)
      .filter((h) => !onList.has(h.norm))
      .sort((a, b) => b.score - a.score || b.count - a.count || (b.lastUsed > a.lastUsed ? 1 : -1))
      .slice(0, limit)
      .map((h) => ({ name: h.name, quantity: h.quantity, source: 'history', timesUsed: h.count, norm: h.norm }));

    const taken = new Set([...onList, ...history.map((h) => h.norm)]);
    const products = fromProducts(queryNorm, limit)
      .filter((p) => !taken.has(p.norm))
      .map((p) => ({ name: p.name, quantity: null, source: 'product', brand: p.brand ?? null, norm: p.norm }));

    // Eigene Historie zuerst (das kauft ihr wirklich), danach Produkte aus der Preis-Datenbank.
    return [...history, ...products]
      .slice(0, limit)
      .map(({ norm, ...rest }) => rest);
  };
}

export async function suggestionsRoutes(app, { pricesDbPath } = {}) {
  const suggest = createSuggester({ db: app.db, pricesDbPath });

  app.get('/api/suggestions', async (req) => {
    const user = app.requireUser(req);
    const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : '';
    const limit = Math.min(Math.max(Number(req.query.limit) || 8, 1), 20);
    let openNames = [];
    if (typeof req.query.listId === 'string' && req.query.listId) {
      const list = app.requireMember(req.query.listId, user.id);
      openNames = app.db
        .prepare('SELECT name FROM items WHERE list_id = ? AND checked = 0')
        .all(list.id)
        .map((r) => r.name);
    }
    return { suggestions: suggest({ userId: user.id, query, openNames, limit }) };
  });
}
