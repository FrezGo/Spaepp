// Preisalarm für beliebige Produkte: „Sag mir Bescheid, wenn Kaffee unter 4,99 € fällt.“
//
//   GET    /api/alerts                      eigene Alarme mit aktuellem besten Preis und Treffer
//   GET    /api/alerts/preview?q=&listId=   passende Preise im Umkreis, bevor man den Alarm anlegt
//   POST   /api/alerts                      { query, targetCents, listId? }
//   PATCH  /api/alerts/:id                  { targetCents?, active?, query? }
//   DELETE /api/alerts/:id
//
// Der Standort kommt wie beim Spezi-Tracker von einer Einkaufsliste (Umkreis 10 km). Ohne listId
// gilt die zuletzt geänderte Liste mit Standort, so folgt der Alarm dem Nutzer, wenn er umzieht.
//
// Benachrichtigt wird auf dem Handy selbst (lokale Benachrichtigung, kein Push-Dienst nötig):
// Die App fragt GET /api/alerts im Hintergrund ab und meldet jeden neuen `hit.key` einmal.
// Zusätzlich prüft der Server alle 30 Minuten und schickt bei einem neuen Treffer
// `alerts.changed` über den WebSocket, damit eine offene App sofort Bescheid gibt.
//
// Preise kommen direkt aus prices.db (nur lesend). Der Importer sucht die Alarm-Begriffe jede Nacht
// mit (importer/src/appdata.js liest price_alerts), damit es zu jedem Alarm überhaupt Preise gibt.

import { createStoreFinder, DEFAULT_RADIUS_KM } from '../stores/index.js';
import { createPricesDbReader, findPricesInDb, storesFromDb } from '../compare/localPrices.js';
import { chainName, formatQuantity } from '../offers/index.js';
import { newId } from '../auth.js';

// Ältere Preise sind für einen Alarm zu unsicher (Angebote wechseln wöchentlich).
const MAX_AGE_DAYS = 30;
const MAX_ALERTS_PER_USER = 50;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export function ensureAlertTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS price_alerts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      list_id TEXT REFERENCES lists(id) ON DELETE SET NULL,
      query TEXT NOT NULL,
      target_cents INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      last_hit_key TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_price_alerts_user ON price_alerts(user_id);
  `);
}

const UMLAUTS = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
// Gleiche Normalisierung wie name_norm in prices.db.
function normName(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => UMLAUTS[c])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function queryTokens(query) {
  return normName(query).split(' ').filter((t) => t.length > 1);
}

/**
 * Passt der Produktname zur Suche? Jedes Wort der Suche muss ein Wort im Namen beginnen
 * (oder darin als Wortteil am Ende stehen, z. B. „kaffee“ in „Röstkaffee“).
 * „Eis“ trifft also „Eis Vanille“, aber nicht „Reis“ (Wortenden zählen erst ab 4 Buchstaben).
 */
export function nameMatches(name, tokens) {
  const words = normName(name).split(' ');
  return tokens.every((t) => words.some((w) => w.startsWith(t) || (t.length >= 4 && w.endsWith(t))));
}

function priceView(p) {
  const chainWide = p.chainWide;
  return {
    priceId: p.priceId,
    productName: p.product.name,
    quantity: formatQuantity(p.product.quantity),
    chain: p.chain,
    chainName: chainName(p.chain),
    store: chainWide
      ? { name: chainName(p.chain), address: null, distanceKm: null, allBranches: true }
      : {
          name: p.store.name ?? chainName(p.chain),
          address: [p.store.street, [p.store.postcode, p.store.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || null,
          distanceKm: p.store.distanceKm,
          allBranches: false,
        },
    priceCents: p.priceCents,
    regularPriceCents: p.regularPriceCents && p.regularPriceCents > p.priceCents ? p.regularPriceCents : null,
    isOffer: p.isOffer,
    validTo: p.validTo ?? null,
    source: p.source,
    observedAt: p.observedAt,
  };
}

/**
 * Alle aktuellen Preise zur Suche im Umkreis, günstigste zuerst.
 * @param chainsNearby Set der Ketten mit Markt im Umkreis, oder null wenn unbekannt.
 *                     Kettenweite Preise (Aldi u. a.) zählen nur, wenn die Kette hier einen Markt hat.
 */
export function matchingPrices(pdb, query, near, { radiusKm = DEFAULT_RADIUS_KM, chainsNearby = null, limit = 30 } = {}) {
  const tokens = queryTokens(query);
  if (!tokens.length) return [];
  return findPricesInDb(pdb, { text: query, near, radiusKm, limit: 500, maxAgeDays: MAX_AGE_DAYS })
    .filter((p) => nameMatches(p.product.name, tokens))
    .filter((p) => !p.chainWide || !chainsNearby || chainsNearby.has(p.chain))
    .slice(0, limit)
    .map(priceView);
}

/** Schlüssel für „diesen Treffer schon gemeldet“: neu, wenn sich Preis, Markt, Angebot oder Wunschpreis ändern. */
export function hitKey(alert, best) {
  return [alert.id, alert.target_cents, best.chain, best.store.allBranches ? '*' : best.store.name, best.priceCents, best.validTo ?? ''].join('|');
}

/** Reine Auswertung eines Alarms (testbar ohne HTTP). */
export function evaluate(alert, prices) {
  const best = prices[0] ?? null;
  const hit = best && best.priceCents <= alert.target_cents ? { ...best, key: hitKey(alert, best) } : null;
  return { best, hit, matches: prices.length };
}

export async function alertsRoutes(app, { fetchStores, pricesDbPath = null, checkEveryMs = 0 } = {}) {
  const { db, requireUser, requireMember, pushToUsers } = app;
  ensureAlertTables(db);
  const findStoresNearby = createStoreFinder({ db, ...(fetchStores ? { fetchStores } : {}) });
  const pricesDb = createPricesDbReader(pricesDbPath);

  function listsWithLocation(userId) {
    return db
      .prepare(
        `SELECT l.id, l.name, l.location_label, l.location_lat, l.location_lng FROM lists l
         JOIN list_members m ON m.list_id = l.id AND m.user_id = ?
         WHERE l.location_lat IS NOT NULL AND l.location_lng IS NOT NULL
         ORDER BY l.updated_at DESC`,
      )
      .all(userId);
  }

  /** Liste, deren Standort der Alarm nutzt; null, wenn der Nutzer keine Liste mit Standort hat. */
  function listFor(userId, listId) {
    if (listId) {
      const list = db
        .prepare(
          `SELECT l.* FROM lists l JOIN list_members m ON m.list_id = l.id AND m.user_id = ?
           WHERE l.id = ? AND l.location_lat IS NOT NULL`,
        )
        .get(userId, listId);
      if (list) return list;
    }
    return listsWithLocation(userId)[0] ?? null;
  }

  // Ketten mit Markt im Umkreis, je Standort kurz zwischengespeichert (der Store-Finder cached selbst 7 Tage).
  async function chainsNear(near, log) {
    try {
      const found = await findStoresNearby({ ...near, radiusKm: DEFAULT_RADIUS_KM });
      return new Set(found.stores.map((s) => s.chain).filter(Boolean));
    } catch (err) {
      log?.warn?.({ err: err.message }, 'Marktsuche für Preisalarm fehlgeschlagen');
      try {
        const pdb = pricesDb();
        const stores = pdb ? storesFromDb(pdb, { ...near, radiusKm: DEFAULT_RADIUS_KM }) : [];
        if (stores.length) return new Set(stores.map((s) => s.chain));
      } catch {
        // dann ohne Einschränkung
      }
      return null;
    }
  }

  async function pricesFor(query, list, log, limit) {
    const pdb = pricesDb();
    if (!pdb || !list) return [];
    const near = { lat: list.location_lat, lng: list.location_lng };
    const chainsNearby = await chainsNear(near, log);
    return matchingPrices(pdb, query, near, { chainsNearby, limit });
  }

  async function view(alert, log) {
    const list = listFor(alert.user_id, alert.list_id);
    let prices = [];
    try {
      prices = await pricesFor(alert.query, list, log, 30);
    } catch (err) {
      log?.error?.(err, 'Preisalarm: prices.db nicht lesbar');
    }
    const { best, hit, matches } = evaluate(alert, prices);
    return {
      id: alert.id,
      query: alert.query,
      targetCents: alert.target_cents,
      active: !!alert.active,
      listId: alert.list_id ?? null,
      location: list ? { listId: list.id, listName: list.name, label: list.location_label ?? null } : null,
      best,
      // Pausierte Alarme melden nichts
      hit: alert.active ? hit : null,
      matches,
      createdAt: alert.created_at,
    };
  }

  function ownAlert(id, userId) {
    const alert = db.prepare('SELECT * FROM price_alerts WHERE id = ? AND user_id = ?').get(id, userId);
    if (!alert) throw httpError(404, 'Preisalarm nicht gefunden');
    return alert;
  }

  function parseTarget(v) {
    const cents = Number(v);
    if (!Number.isInteger(cents) || cents < 1 || cents > 100_000) throw httpError(400, 'Bitte einen Wunschpreis zwischen 0,01 € und 1.000 € angeben');
    return cents;
  }

  function parseQuery(v) {
    if (typeof v !== 'string' || !v.trim()) throw httpError(400, 'Welches Produkt? Bitte einen Namen eintippen');
    const q = v.trim().replace(/\s+/g, ' ');
    if (q.length > 120) throw httpError(400, 'Produktname ist zu lang');
    if (!queryTokens(q).length) throw httpError(400, 'Bitte mindestens zwei Buchstaben eintippen');
    return q;
  }

  function parseListId(userId, v) {
    if (v === undefined || v === null || v === '') return null;
    if (typeof v !== 'string') throw httpError(400, 'listId ungültig');
    const list = requireMember(v, userId);
    if (list.location_lat == null) throw httpError(409, 'Die Liste hat noch keinen Standort');
    return list.id;
  }

  app.get('/api/alerts', async (req) => {
    const user = requireUser(req);
    const rows = db.prepare('SELECT * FROM price_alerts WHERE user_id = ? ORDER BY created_at DESC, rowid DESC').all(user.id);
    const alerts = [];
    for (const r of rows) alerts.push(await view(r, req.log));
    return {
      alerts,
      lists: listsWithLocation(user.id).map((l) => ({ id: l.id, name: l.name, locationLabel: l.location_label ?? null })),
      radiusKm: DEFAULT_RADIUS_KM,
      pricesAvailable: !!pricesDb(),
    };
  });

  app.get('/api/alerts/preview', async (req) => {
    const user = requireUser(req);
    const q = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
    const list = listFor(user.id, typeof req.query?.listId === 'string' ? req.query.listId : null);
    if (!list) throw httpError(409, 'Leg zuerst eine Liste mit Standort an, dann sucht Späpp dort nach Preisen.');
    const prices = queryTokens(q).length ? await pricesFor(q, list, req.log, 20) : [];
    return { query: q, prices, location: { listId: list.id, listName: list.name, label: list.location_label ?? null } };
  });

  app.post('/api/alerts', async (req, reply) => {
    const user = requireUser(req);
    const b = req.body ?? {};
    const query = parseQuery(b.query);
    const targetCents = parseTarget(b.targetCents);
    const listId = parseListId(user.id, b.listId);
    if (!listFor(user.id, listId)) throw httpError(409, 'Leg zuerst eine Liste mit Standort an, dann sucht Späpp dort nach Preisen.');
    const { n } = db.prepare('SELECT COUNT(*) AS n FROM price_alerts WHERE user_id = ?').get(user.id);
    if (n >= MAX_ALERTS_PER_USER) throw httpError(400, `Höchstens ${MAX_ALERTS_PER_USER} Preisalarme`);
    const id = newId();
    db.prepare('INSERT INTO price_alerts (id, user_id, list_id, query, target_cents) VALUES (?, ?, ?, ?, ?)').run(id, user.id, listId, query, targetCents);
    const alert = await view(ownAlert(id, user.id), req.log);
    if (alert.hit) db.prepare('UPDATE price_alerts SET last_hit_key = ? WHERE id = ?').run(alert.hit.key, id);
    reply.code(201);
    return { alert };
  });

  app.patch('/api/alerts/:id', async (req) => {
    const user = requireUser(req);
    const alert = ownAlert(req.params.id, user.id);
    const b = req.body ?? {};
    const query = b.query === undefined ? alert.query : parseQuery(b.query);
    const target = b.targetCents === undefined ? alert.target_cents : parseTarget(b.targetCents);
    const active = b.active === undefined ? alert.active : b.active ? 1 : 0;
    const listId = b.listId === undefined ? alert.list_id : parseListId(user.id, b.listId);
    db.prepare('UPDATE price_alerts SET query = ?, target_cents = ?, active = ?, list_id = ? WHERE id = ?').run(query, target, active, listId, alert.id);
    return { alert: await view(ownAlert(alert.id, user.id), req.log) };
  });

  app.delete('/api/alerts/:id', async (req) => {
    const user = requireUser(req);
    const alert = ownAlert(req.params.id, user.id);
    db.prepare('DELETE FROM price_alerts WHERE id = ?').run(alert.id);
    return { ok: true };
  });

  /** Alle aktiven Alarme prüfen; bei neuem Treffer die offenen Apps des Nutzers anstupsen. */
  async function checkAll() {
    if (!pricesDb()) return 0;
    const rows = db.prepare('SELECT * FROM price_alerts WHERE active = 1').all();
    const notify = new Set();
    for (const r of rows) {
      try {
        const v = await view(r, app.log);
        const key = v.hit?.key ?? null;
        if (key !== r.last_hit_key) {
          db.prepare('UPDATE price_alerts SET last_hit_key = ? WHERE id = ?').run(key, r.id);
          if (key) notify.add(r.user_id);
        }
      } catch (err) {
        app.log.warn({ err: err.message, alert: r.id }, 'Preisalarm-Prüfung fehlgeschlagen');
      }
    }
    if (notify.size) pushToUsers?.([...notify], { type: 'alerts.changed' });
    return notify.size;
  }
  // Für Tests und manuelles Anstoßen: app.priceAlerts.check() (Objekt kommt aus app.js, Plugins sind gekapselt)
  if (app.priceAlerts) app.priceAlerts.check = checkAll;

  if (checkEveryMs > 0) {
    let running = false;
    const timer = setInterval(async () => {
      if (running) return;
      running = true;
      try {
        await checkAll();
      } finally {
        running = false;
      }
    }, checkEveryMs);
    timer.unref?.();
    app.addHook('onClose', async () => clearInterval(timer));
  }
}
