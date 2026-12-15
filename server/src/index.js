import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { buildApp } from './app.js';

const dbPath = process.env.DB_PATH ?? './data/spaepp.db';
mkdirSync(dirname(dbPath), { recursive: true });

const app = buildApp({
  dbPath,
  registrationCode: process.env.REGISTRATION_CODE || null,
  logger: true,
  webDir: process.env.WEB_DIR || null,
});

const port = Number(process.env.PORT ?? 8080);
app.listen({ port, host: '0.0.0.0' }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
