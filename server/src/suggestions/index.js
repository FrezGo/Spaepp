// Autovervollständigung für Artikel: GET /api/suggestions?q=mil&listId=...
//
// Quellen, in dieser Reihenfolge gewichtet:
//  1. "history": was du oder deine Listen-Mitglieder schon einmal eingetragen habt
//     (häufig und kürzlich benutzt = weiter oben, mit zuletzt benutzter Menge).
//     Dazu gehören auch gemerkte eigene Produkte (known_products), die längst
//     wieder von der Liste gelöscht sind.
//  2. "category": Überkategorien wie "Obst", "Milch" oder "Drogerie" (siehe catalog.js)
//  3. "catalog": allgemeine Produktnamen aus dem eingebauten Grundkatalog (catalog.js),
//     damit jedes übliche Produkt vorgeschlagen wird, auch ohne Preisdaten
//  4. "product": Produktnamen aus der Preis-Datenbank des Importers (prices.db, nur lesend)
//
// Einträge, die auf der aktuellen Liste schon offen stehen, werden nicht vorgeschlagen.

import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { buildCatalogIndex } from './catalog.js';
import { knownProducts } from '../listmemory/index.js';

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
  // Alle Wörter kommen irgendwo vor, z. B. "bio milch" -> "Vollmilch Bio"
  if (words.length > 1 && words.every((w) => nameNorm.includes(w))) return 1;
  return 0;
}

function escapeLike(s) {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

// Bester Treffer über Name und Suchwörter eines Katalog-Eintrags.
// Bei sehr kurzer Eingabe ("mi") zählen Treffer mitten im Wort nicht, sonst passt fast alles.
function bestScore(keys, queryNorm) {
  let best = 0;
  for (const k of keys) best = Math.max(best, matchScore(k, queryNorm));
  if (best === 1 && queryNorm.length < 3) return 0;
  return best;
}

export function openPricesDbReadOnly(path) {
  if (!path || !existsSync(path)) return null;
  try {
    return new DatabaseSync(path, { readOnly: true });
  } catch {
    return null;
  }
}

export function createSuggester({ db, pricesDbPath, catalog = buildCatalogIndex() }) {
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
      else byName.set(norm, { name: r.name, quantity: r.quantity, count: 1, score, norm, lastUsed: r.updated_at, category: null });
    }
    // Gemerkte Produkte: überleben das Löschen und kennen die gewählte Kategorie.
    const known = new Map();
    for (const k of knownProducts(db, userId)) {
      const score = matchScore(k.name_norm, queryNorm);
      if (!score) continue;
      const entry = known.get(k.name_norm);
      if (entry) entry.count += k.times_used;
      else known.set(k.name_norm, { name: k.name, quantity: k.quantity, count: k.times_used, score, norm: k.name_norm, lastUsed: k.last_used, category: k.category });
    }
    for (const [norm, k] of known) {
      const entry = byName.get(norm);
      if (!entry) byName.set(norm, k);
      else {
        entry.count = Math.max(entry.count, k.count);
        entry.category = k.category;
        if (k.lastUsed > entry.lastUsed) {
          entry.lastUsed = k.lastUsed;
          entry.quantity = k.quantity ?? entry.quantity;
        }
      }
    }
    return [...byName.values()];
  }

  function fromProducts(queryNorm, limit) {
    const pdb = prices();
    if (!pdb) return [];
    try {
      // Jedes eingetippte Wort muss irgendwo im Namen vorkommen ("bio milch" findet "Milch Bio 1 l").
      // Treffer am Namensanfang zuerst, sonst würden häufige Produkte bessere Treffer verdrängen.
      const words = queryNorm.split(' ').filter(Boolean);
      const where = words.map(() => `p.name_norm LIKE ? ESCAPE '\\'`).join(' AND ');
      const rows = pdb
        .prepare(
          `SELECT p.name, p.name_norm, p.brand, COUNT(pr.id) AS n
             FROM products p
             LEFT JOIN prices pr ON pr.product_id = p.id
            WHERE ${where}
            GROUP BY p.id
            ORDER BY (p.name_norm LIKE ? ESCAPE '\\') DESC, n DESC
            LIMIT 500`,
        )
        .all(...words.map((w) => `%${escapeLike(w)}%`), `${escapeLike(queryNorm)}%`);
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

  function fromCatalog(queryNorm) {
    const categories = [];
    const generic = [];
    // Produkte einer passenden Kategorie ("obst" -> Äpfel, Bananen …), mit dem Trefferwert der Kategorie
    const boosted = new Map();
    for (const e of catalog) {
      if (e.kind !== 'category') continue;
      const score = bestScore(e.keys, queryNorm);
      if (!score) continue;
      categories.push({ ...e, score });
      if (score >= 3) for (const m of e.members) boosted.set(normName(m), Math.max(boosted.get(normName(m)) ?? 0, score));
    }
    for (const e of catalog) {
      if (e.kind !== 'generic') continue;
      let score = bestScore(e.keys, queryNorm);
      // Produkte der passenden Kategorie direkt hinter den besten Namenstreffern.
      // Heißt die Eingabe genau wie die Kategorie ("obst"), stehen ihre Produkte in Katalog-Reihenfolge
      // vor anderen Namen, die nur zufällig so anfangen ("Obstler", "Obstbrei").
      const catScore = boosted.get(e.norm);
      if (catScore === 4) score = Math.max(score === 4 ? 4 : 0, 3.5);
      else if (catScore) score = Math.max(score, 2.5 + score / 10);
      if (score) generic.push({ ...e, score });
    }
    // Bei Gleichstand gilt die Reihenfolge im Katalog (dort steht Gängiges vorne).
    categories.sort((a, b) => b.score - a.score);
    generic.sort((a, b) => b.score - a.score);
    return { categories, generic };
  }

  return function suggest({ userId, query, openNames = [], limit = 8 }) {
    const queryNorm = normName(query);
    if (!queryNorm) return [];
    const onList = new Set(openNames.map(normName));

    const history = fromHistory(userId, queryNorm)
      .filter((h) => !onList.has(h.norm))
      .sort((a, b) => b.score - a.score || b.count - a.count || (b.lastUsed > a.lastUsed ? 1 : -1))
      .slice(0, limit)
      .map((h) => ({ name: h.name, quantity: h.quantity, source: 'history', timesUsed: h.count, category: h.category ?? undefined, norm: h.norm }));

    const taken = new Set([...onList, ...history.map((h) => h.norm)]);
    const out = [...history];
    const room = () => limit - out.length;
    const add = (s) => {
      if (room() <= 0 || taken.has(s.norm)) return false;
      taken.add(s.norm);
      out.push(s);
      return true;
    };

    const { categories, generic } = fromCatalog(queryNorm);

    // Überkategorien: höchstens zwei, damit genug Platz für einzelne Produkte bleibt.
    let cats = 0;
    for (const c of categories) {
      if (cats >= 2) break;
      if (add({ name: c.name, quantity: null, source: 'category', members: c.members.slice(0, 6), norm: c.norm })) cats += 1;
    }

    // Allgemeine Produkte und echte Produkte aus den Preisdaten gemischt nach Trefferqualität.
    // Gibt es Preisdaten-Treffer, bekommen sie mindestens zwei Plätze.
    const products = fromProducts(queryNorm, limit)
      .filter((p) => !taken.has(p.norm))
      .map((p) => ({ name: p.name, quantity: null, source: 'product', brand: p.brand ?? null, norm: p.norm, score: p.score }));
    const reserved = Math.min(products.length, 2);
    const genericLeft = generic
      .filter((g) => !taken.has(g.norm))
      .map((g) => ({ name: g.name, quantity: null, source: 'catalog', category: g.category, norm: g.norm, score: g.score }));
    let gi = 0;
    let pi = 0;
    while (room() > 0 && (gi < genericLeft.length || pi < products.length)) {
      const productsStillNeeded = Math.max(0, reserved - pi);
      const g = genericLeft[gi];
      const p = products[pi];
      const takeProduct = p && (!g || room() <= productsStillNeeded || p.score > g.score);
      if (takeProduct) {
        add(p);
        pi += 1;
      } else {
        add(g);
        gi += 1;
      }
    }

    return out.slice(0, limit).map(({ norm, score, ...rest }) => rest);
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
