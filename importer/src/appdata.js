// Reads what to import from the main app's database (read-only):
// - search terms = names of items on shopping lists
// - areas = locations of shopping lists
// - alertTerms = products people set a price alert for (server/src/alerts), always searched
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { normName } from './normalize.js';

export function readAppData(appDbPath) {
  if (!appDbPath || !existsSync(appDbPath)) return { terms: [], areas: [], alertTerms: [] };
  let db;
  try {
    db = new DatabaseSync(appDbPath, { readOnly: true });
    db.exec('PRAGMA busy_timeout = 5000');
    const items = tableExists(db, 'items')
      ? db.prepare('SELECT name, MAX(updated_at) AS last FROM items GROUP BY lower(name) ORDER BY last DESC LIMIT 500').all()
      : [];
    const lists = tableExists(db, 'lists')
      ? db.prepare('SELECT DISTINCT location_lat AS lat, location_lng AS lng FROM lists WHERE location_lat IS NOT NULL').all()
      : [];
    const alerts = tableExists(db, 'price_alerts')
      ? db.prepare('SELECT query, MAX(created_at) AS last FROM price_alerts WHERE active = 1 GROUP BY lower(query) ORDER BY last DESC LIMIT 100').all()
      : [];
    return {
      terms: items.map((r) => r.name),
      areas: lists.map((r) => ({ lat: r.lat, lng: r.lng })),
      alertTerms: alerts.map((r) => r.query),
    };
  } catch (e) {
    return { terms: [], areas: [], alertTerms: [], error: e.message };
  } finally {
    db?.close();
  }
}

function tableExists(db, name) {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
}

// "Milch", "milch ", "MILCH" -> one term; keep order of first appearance.
export function dedupeTerms(terms) {
  const seen = new Set();
  const out = [];
  for (const t of terms) {
    const key = normName(t);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(String(t).trim());
  }
  return out;
}

// Merge areas that are within ~5 km of each other so Open Prices is not queried twice.
export function dedupeAreas(areas) {
  const out = [];
  for (const a of areas) {
    if (!Number.isFinite(a.lat) || !Number.isFinite(a.lng)) continue;
    if (!out.some((b) => Math.abs(a.lat - b.lat) < 0.045 && Math.abs(a.lng - b.lng) < 0.07)) out.push(a);
  }
  return out;
}

// "52.52,13.40;48.13,11.58" -> [{lat,lng},...]
export function parseAreas(text) {
  return String(text ?? '')
    .split(';')
    .map((s) => s.split(',').map(Number))
    .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng))
    .map(([lat, lng]) => ({ lat, lng }));
}
