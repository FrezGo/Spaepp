import { readAppData, dedupeTerms, dedupeAreas, parseAreas } from './appdata.js';
import { importOpenPrices, SOURCE as OP } from './sources/openprices.js';
import { importAldiSued, SOURCE as ALDI } from './sources/aldi-sued.js';
import { importRewe, SOURCE as REWE } from './sources/rewe.js';
import { assortmentSlice } from './assortment.js';

// Used when no shopping list has items yet, so there is something to compare from day one.
export const STAPLES = [
  'Milch', 'Butter', 'Eier', 'Toastbrot', 'Mehl', 'Zucker', 'Nudeln', 'Reis', 'Joghurt', 'Gouda',
  'Kaffee', 'Bananen', 'Äpfel', 'Tomaten', 'Kartoffeln', 'Zwiebeln', 'Haferflocken', 'Mineralwasser',
  'Toilettenpapier', 'Sahne',
];

// Products the app tracks over time (server/src/tracker). Always searched, so their price history fills up.
export const TRACKED_TERMS = ['Paulaner Spezi'];

export function readConfig(env = process.env) {
  return {
    appDbPath: env.APP_DB_PATH || '/data/spaepp.db',
    sources: String(env.SOURCES || 'openprices,aldi-sued').split(',').map((s) => s.trim()).filter(Boolean),
    extraTerms: String(env.EXTRA_TERMS || '').split(',').map((s) => s.trim()).filter(Boolean),
    areas: parseAreas(env.AREAS),
    radiusKm: Number(env.RADIUS_KM || 15),
    reweMarkets: String(env.REWE_MARKETS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((id) => ({ id })),
    maxTerms: Number(env.MAX_TERMS || 150),
    // Begriffe aus dem Grundsortiment (assortment.js) pro Lauf, 0 schaltet es ab.
    assortmentPerRun: Number(env.ASSORTMENT_PER_RUN ?? 80),
  };
}

export async function runImports({ store, config, only, fetchImpl = fetch, log = console.log, delays = true }) {
  const app = readAppData(config.appDbPath);
  if (app.error) log(`Konnte App-Datenbank nicht lesen: ${app.error}`);
  let terms = dedupeTerms([...app.terms, ...config.extraTerms]);
  if (!terms.length) terms = STAPLES;
  terms = dedupeTerms([...TRACKED_TERMS, ...(app.alertTerms ?? []), ...terms]).slice(0, config.maxTerms);
  // Danach ein Stück Grundsortiment, damit prices.db auch Produkte kennt, die noch auf keiner Liste stehen.
  terms = dedupeTerms([...terms, ...assortmentSlice(config.assortmentPerRun ?? 0, config.day)]);
  const areas = dedupeAreas([...app.areas, ...config.areas]);

  const wanted = only ? [only] : config.sources;
  const results = {};
  for (const source of wanted) {
    if (source === 'openprices') {
      if (!areas.length) {
        results[OP] = { ok: true, imported: 0, message: 'Noch keine Liste mit Standort und kein AREAS gesetzt' };
        continue;
      }
      results[OP] = await store.run(OP, () => importOpenPrices({ store, areas, radiusKm: config.radiusKm, fetchImpl, log }));
    } else if (source === 'aldi-sued') {
      results[ALDI] = await store.run(ALDI, () => importAldiSued({ store, terms, fetchImpl, log, delayMs: delays ? 1500 : 0 }));
    } else if (source === 'rewe') {
      if (!config.reweMarkets.length) {
        results[REWE] = { ok: true, imported: 0, message: 'REWE_MARKETS nicht gesetzt, übersprungen' };
        continue;
      }
      results[REWE] = await store.run(REWE, () => importRewe({ store, terms, markets: config.reweMarkets, fetchImpl, log, delayMs: delays ? 3000 : 0 }));
    } else {
      results[source] = { ok: false, imported: 0, message: 'Unbekannte Quelle' };
    }
    log(`${source}: ${JSON.stringify(results[Object.keys(results).at(-1)])}`);
  }
  return results;
}
