import { setDefaultResultOrder } from 'node:dns';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildApp } from './app.js';
import { dropRoot } from './droproot.js';

// Viele Heimnetze haben kein funktionierendes IPv6: Open Food Facts & Co. zuerst über IPv4 ansprechen.
setDefaultResultOrder('ipv4first');

const dbPath = process.env.DB_PATH ?? './data/spaepp.db';
// Ohne root-Rechte weiterlaufen (siehe droproot.js), bevor die Datenbank geöffnet wird.
dropRoot({ dataDir: dirname(dbPath) });
mkdirSync(dirname(dbPath), { recursive: true });

const app = buildApp({
  dbPath,
  registrationCode: process.env.REGISTRATION_CODE || null,
  logger: true,
  webDir: process.env.WEB_DIR || null,
  // Preis-Datenbank des Importers (gleicher data-Ordner), nur lesend für Produktvorschläge
  pricesDbPath: process.env.PRICES_DB_PATH ?? join(dirname(dbPath), 'prices.db'),
  // Preisalarme alle 30 Minuten prüfen und offene Apps bei neuem Treffer anstupsen
  alertCheckEveryMs: 30 * 60_000,
});

const port = Number(process.env.PORT ?? 8080);
app.listen({ port, host: '0.0.0.0' }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
