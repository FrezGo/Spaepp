// Wiederkehrende Artikel: GET /api/lists/:id/recurring, POST /api/lists/:id/recurring/dismiss
//
// Die App merkt sich, was auf einer Liste abgehakt (= gekauft) wird, erkennt daraus den
// Kaufrhythmus (z. B. "Milch etwa alle 5 Tage") und schlägt Artikel vor,
//  - sobald sie wieder fällig sind, oder
//  - wenn sie gerade im Umkreis der Liste im Angebot sind, auch wenn sie noch nicht fällig sind.
//
// Käufe werden per SQLite-Trigger auf der Tabelle items aufgezeichnet. So braucht der
// Abhaken-Weg in app.js keine Änderung und jeder künftige Weg zum Abhaken zählt automatisch mit.

import { normName } from '../suggestions/index.js';
import { createImporterLookup } from '../compare/routes.js';
import { createPricesDbReader, lookupPricesInDb } from '../compare/localPrices.js';
import { createStoreFinder, DEFAULT_RADIUS_KM } from '../stores/index.js';
import { chainName } from '../offers/index.js';

const DAY_MS = 86_400_000;
/** So viele verschiedene Kauftage braucht es, bevor ein Rhythmus geschätzt wird. */
export const MIN_DAYS_FOR_RHYTHM = 3;
/** Ab so vielen Kauftagen gilt ein Artikel als "regelmäßig" und wird bei Angeboten vorgeschlagen. */
export const MIN_DAYS_FOR_OFFERS = 2;
const MAX_INTERVAL_DAYS = 120;
const MAX_OFFER_TERMS = 25;
const OFFER_TIMEOUT_MS = 8_000;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/** SQLite datetime('now') ("2026-12-17 10:00:00", UTC) oder ISO-Text in Millisekunden. */
export function parseDbTime(s) {
  if (!s) return NaN;
  const iso = s.includes('T') ? s : `${s.replace(' ', 'T')}Z`;
  return Date.parse(iso);
}

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function ensureRecurringTables(db) {
  const existed = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'purchases'").get();
  db.exec(`
    CREATE TABLE IF NOT EXISTS purchases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
      item_id TEXT,
      name TEXT NOT NULL,
      quantity TEXT,
      bought_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_purchases_list ON purchases(list_id, bought_at);
    CREATE INDEX IF NOT EXISTS idx_purchases_item ON purchases(item_id);

    CREATE TABLE IF NOT EXISTS recurring_dismissals (
      list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
      name_norm TEXT NOT NULL,
      until TEXT NOT NULL,
      PRIMARY KEY (list_id, name_norm)
    );

    -- Abhaken = gekauft
    CREATE TRIGGER IF NOT EXISTS trg_items_bought AFTER UPDATE OF checked ON items
    WHEN NEW.checked = 1 AND OLD.checked = 0
    BEGIN
      INSERT INTO purchases (list_id, item_id, name, quantity) VALUES (NEW.list_id, NEW.id, NEW.name, NEW.quantity);
    END;

    -- Versehentlich abgehakt und gleich wieder zurück: diesen Kauf nicht mitzählen.
    CREATE TRIGGER IF NOT EXISTS trg_items_unbought AFTER UPDATE OF checked ON items
    WHEN NEW.checked = 0 AND OLD.checked = 1
    BEGIN
      DELETE FROM purchases WHERE item_id = NEW.id AND bought_at >= datetime('now', '-12 hours');
    END;

    -- Schon abgehakt eingetragen (z. B. künftige Importe): ebenfalls ein Kauf.
    CREATE TRIGGER IF NOT EXISTS trg_items_bought_insert AFTER INSERT ON items
    WHEN NEW.checked = 1
    BEGIN
      INSERT INTO purchases (list_id, item_id, name, quantity) VALUES (NEW.list_id, NEW.id, NEW.name, NEW.quantity);
    END;
  `);
  // Beim allerersten Start: was schon abgehakt auf Listen steht, zählt als bisheriger Kauf.
  if (!existed) {
    db.exec(`
      INSERT INTO purchases (list_id, item_id, name, quantity, bought_at)
      SELECT list_id, id, name, quantity, updated_at FROM items WHERE checked = 1
    `);
  }
}

/**
 * Reine Auswertung (testbar ohne HTTP und Datenbank).
 * @param {Array<{name: string, quantity: string|null, boughtAt: number}>} purchases  Käufe einer Liste
 * @param {{ now?: number, openNames?: Iterable<string>, dismissed?: Map<string, number> }} opts
 *        openNames: normalisierte Namen, die gerade offen auf der Liste stehen
 *        dismissed: normalisierter Name -> ausgeblendet bis (ms)
 * @returns alle regelmäßigen Artikel mit Rhythmus und Fälligkeit, Fällige zuerst
 */
export function analyzePurchases(purchases, { now = Date.now(), openNames = [], dismissed = new Map() } = {}) {
  const open = new Set(openNames);
  const groups = new Map();
  for (const p of purchases) {
    const norm = normName(p.name);
    if (!norm || !Number.isFinite(p.boughtAt)) continue;
    let g = groups.get(norm);
    if (!g) groups.set(norm, (g = { norm, days: new Set(), last: null }));
    // Mehrere Käufe am selben Tag zählen einmal (z. B. zwei Listeneinträge "Milch").
    g.days.add(Math.floor(p.boughtAt / DAY_MS));
    if (!g.last || p.boughtAt >= g.last.boughtAt) g.last = p;
  }

  const out = [];
  for (const g of groups.values()) {
    if (open.has(g.norm)) continue;
    if ((dismissed.get(g.norm) ?? 0) > now) continue;
    const days = [...g.days].sort((a, b) => a - b);
    if (days.length < MIN_DAYS_FOR_OFFERS) continue;

    const today = Math.floor(now / DAY_MS);
    const daysSince = today - days[days.length - 1];
    let intervalDays = null;
    let dueInDays = null;
    if (days.length >= MIN_DAYS_FOR_RHYTHM) {
      const gaps = days.slice(1).map((d, i) => d - days[i]);
      const m = Math.max(1, Math.round(median(gaps)));
      if (m <= MAX_INTERVAL_DAYS) {
        intervalDays = m;
        dueInDays = m - daysSince;
      }
    }
    // Lange nicht mehr gekauft (mehr als 3 Runden verpasst): wohl nicht mehr gewünscht.
    const stale = intervalDays != null ? daysSince > intervalDays * 3 + 14 : daysSince > 90;
    if (stale) continue;
    // Fällig: höchstens einen Tag vor dem üblichen Abstand (bei kurzen Rhythmen erst am Tag selbst).
    const due = dueInDays != null && dueInDays <= (intervalDays >= 4 ? 1 : 0);

    out.push({
      key: g.norm,
      name: g.last.name,
      quantity: g.last.quantity ?? null,
      timesBought: days.length,
      lastBoughtAt: new Date(g.last.boughtAt).toISOString(),
      daysSince,
      intervalDays,
      dueInDays,
      due,
    });
  }
  out.sort((a, b) => Number(b.due) - Number(a.due) || (a.dueInDays ?? 999) - (b.dueInDays ?? 999) || b.timesBought - a.timesBought);
  return out;
}

/**
 * Bestes aktuelles Angebot pro Artikel aus der Preisabfrage (gleiches Format wie /prices/lookup).
 * Kettenweite Angebote zählen nur, wenn die Kette einen Markt im Umkreis hat (stores bekannt).
 */
export function pickOffers(results, stores) {
  const chainsHere = stores ? new Set(stores.map((s) => s.chain).filter(Boolean)) : null;
  const out = new Map();
  for (const [term, entry] of Object.entries(results ?? {})) {
    let best = null;
    for (const p of entry?.prices ?? []) {
      if (!p?.isOffer || !Number.isFinite(p.priceCents)) continue;
      if (p.chainWide && chainsHere && !chainsHere.has(p.chain)) continue;
      if (!best || p.priceCents < best.priceCents) best = p;
    }
    if (!best) continue;
    const regular = best.regularPriceCents && best.regularPriceCents > best.priceCents ? best.regularPriceCents : null;
    out.set(term, {
      productName: best.product?.name ?? null,
      brand: best.product?.brand ?? null,
      chain: best.chain,
      chainName: chainName(best.chain),
      storeName: best.store?.name ?? null,
      allBranches: !best.store,
      priceCents: best.priceCents,
      regularPriceCents: regular,
      discountPercent: regular ? Math.round((1 - best.priceCents / regular) * 100) : null,
      validTo: best.validTo ?? null,
      source: best.source,
      observedAt: best.observedAt,
    });
  }
  return out;
}

export async function recurringRoutes(app, { fetchStores, lookupPrices, pricesDbPath = null, now = Date.now } = {}) {
  const { db, requireUser, requireMember } = app;
  ensureRecurringTables(db);
  const findStoresNearby = createStoreFinder({ db, ...(fetchStores ? { fetchStores } : {}) });
  const lookup = lookupPrices ?? createImporterLookup(process.env.IMPORTER_URL || 'http://importer:8081', fetch, OFFER_TIMEOUT_MS);
  const pricesDb = createPricesDbReader(pricesDbPath);

  // Angebote sind ein Zusatz: fällt alles aus, kommen die Vorschläge eben ohne Angebot.
  async function offersFor(terms, near, log) {
    if (!terms.length) return new Map();
    let results = null;
    try {
      results = await lookup(terms, near, DEFAULT_RADIUS_KM);
    } catch (err) {
      try {
        const pdb = pricesDb();
        if (pdb) results = lookupPricesInDb(pdb, terms, near, DEFAULT_RADIUS_KM);
      } catch (dbErr) {
        log.warn({ err: dbErr.message }, 'Angebote für wiederkehrende Artikel nicht lesbar');
      }
      if (!results) log.warn({ err: err.message }, 'Angebote für wiederkehrende Artikel nicht erreichbar');
    }
    if (!results) return new Map();
    const found = await findStoresNearby({ ...near, radiusKm: DEFAULT_RADIUS_KM }).catch(() => null);
    return pickOffers(results, found?.stores ?? null);
  }

  function analyze(listId) {
    const purchases = db
      .prepare('SELECT name, quantity, bought_at FROM purchases WHERE list_id = ? ORDER BY bought_at DESC LIMIT 5000')
      .all(listId)
      .map((r) => ({ name: r.name, quantity: r.quantity, boughtAt: parseDbTime(r.bought_at) }));
    const openNames = db
      .prepare('SELECT name FROM items WHERE list_id = ? AND checked = 0')
      .all(listId)
      .map((r) => normName(r.name));
    const dismissed = new Map(
      db
        .prepare('SELECT name_norm, until FROM recurring_dismissals WHERE list_id = ?')
        .all(listId)
        .map((r) => [r.name_norm, parseDbTime(r.until)]),
    );
    return analyzePurchases(purchases, { now: now(), openNames, dismissed });
  }

  app.get('/api/lists/:id/recurring', async (req) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    const all = analyze(list.id);

    let offers = new Map();
    if (list.location_lat != null && list.location_lng != null && all.length) {
      const terms = all.slice(0, MAX_OFFER_TERMS).map((a) => a.name);
      offers = await offersFor(terms, { lat: list.location_lat, lng: list.location_lng }, req.log);
    }

    const suggestions = all
      .map((a) => ({ ...a, offer: offers.get(a.name) ?? null }))
      .filter((a) => a.due || a.offer)
      .map((a) => ({ ...a, reason: a.due && a.offer ? 'both' : a.due ? 'due' : 'offer' }));
    return { suggestions };
  });

  // "Nicht jetzt": bis zur nächsten Runde ausblenden (ein Rhythmus-Abstand, mindestens 3 Tage).
  app.post('/api/lists/:id/recurring/dismiss', async (req) => {
    const user = requireUser(req);
    const list = requireMember(req.params.id, user.id);
    const key = normName((req.body ?? {}).key);
    if (!key || key.length > 120) throw httpError(400, 'Artikel fehlt');
    const entry = analyze(list.id).find((a) => a.key === key);
    const days = Math.max(3, entry?.intervalDays ?? 7);
    const until = new Date(now() + days * DAY_MS).toISOString();
    db.prepare(
      `INSERT INTO recurring_dismissals (list_id, name_norm, until) VALUES (?, ?, ?)
       ON CONFLICT(list_id, name_norm) DO UPDATE SET until = excluded.until`,
    ).run(list.id, key, until);
    return { ok: true, until };
  });
}
