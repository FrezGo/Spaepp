import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildApp } from './app.js';

const dbPath = process.env.DB_PATH ?? './data/spaepp.db';
mkdirSync(dirname(dbPath), { recursive: true });

const app = buildApp({
  dbPath,
  registrationCode: process.env.REGISTRATION_CODE || null,
  logger: true,
  webDir: process.env.WEB_DIR || null,
  // Preis-Datenbank des Importers (gleicher data-Ordner), nur lesend für Produktvorschläge
  pricesDbPath: process.env.PRICES_DB_PATH ?? join(dirname(dbPath), 'prices.db'),
});

const port = Number(process.env.PORT ?? 8080);
app.listen({ port, host: '0.0.0.0' }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
