import { openPricesDb } from './db.js';
import { createStore } from './store.js';
import { createHttpServer } from './http.js';
import { readConfig, runImports } from './jobs.js';
import { dropRoot } from './droproot.js';
import { dirname } from 'node:path';

const dbPath = process.env.PRICES_DB_PATH || '/data/prices.db';
const port = Number(process.env.PORT || 8081);
const importHour = Number(process.env.IMPORT_HOUR ?? 4); // local time of the daily run

// Ohne root-Rechte weiterlaufen (siehe droproot.js), bevor die Datenbank geöffnet wird.
dropRoot({ dataDir: dirname(dbPath) });

const store = createStore(openPricesDb(dbPath));
const config = readConfig();
const log = (msg) => console.log(`[${new Date().toISOString()}] ${msg}`);

let running = null;
function triggerImport(only = null) {
  if (running) return running;
  log(`Import startet${only ? ` (nur ${only})` : ''}`);
  running = runImports({ store, config, only, log })
    .catch((e) => log(`Import abgebrochen: ${e.message}`))
    .finally(() => {
      running = null;
      log('Import fertig');
    });
  return running;
}

if (process.argv.includes('--once')) {
  await triggerImport();
  process.exit(0);
}

function scheduleNext() {
  const now = new Date();
  const next = new Date(now);
  next.setHours(importHour, Math.floor(Math.random() * 30), 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  log(`Nächster Import: ${next.toString()}`);
  setTimeout(() => {
    triggerImport();
    scheduleNext();
  }, next - now);
}

createHttpServer({ store, triggerImport }).listen(port, () => log(`Importer läuft auf Port ${port}, Quellen: ${config.sources.join(', ')}`));
// First run shortly after start, so a fresh install has data the same day.
setTimeout(triggerImport, Number(process.env.FIRST_RUN_DELAY_S ?? 60) * 1000);
scheduleNext();
