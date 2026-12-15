import { DatabaseSync } from 'node:sqlite';

// Price database owned by the importer. The main server opens it read-only.
export function openPricesDb(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

    -- One row per product. ean is set when known (Open Prices, user scans).
    -- Chain-specific products without EAN (e.g. Aldi) are keyed by source_key.
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY,
      ean TEXT UNIQUE,
      source_key TEXT UNIQUE,
      name TEXT NOT NULL,
      name_norm TEXT NOT NULL,
      brand TEXT,
      quantity_value REAL,
      quantity_unit TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- A physical store, or a chain-wide pseudo store (external_id = '*').
    CREATE TABLE IF NOT EXISTS stores (
      id INTEGER PRIMARY KEY,
      chain TEXT NOT NULL,
      external_id TEXT NOT NULL,
      osm_id TEXT,
      name TEXT,
      street TEXT,
      postcode TEXT,
      city TEXT,
      lat REAL,
      lon REAL,
      UNIQUE (chain, external_id)
    );

    -- Every observed price. store_id NULL means "valid in every store of the chain".
    CREATE TABLE IF NOT EXISTS prices (
      id INTEGER PRIMARY KEY,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      store_id INTEGER REFERENCES stores(id) ON DELETE CASCADE,
      chain TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      regular_price_cents INTEGER,
      unit_price_cents INTEGER,
      unit TEXT,
      is_offer INTEGER NOT NULL DEFAULT 0,
      valid_to TEXT,
      source TEXT NOT NULL,
      source_ref TEXT,
      user_id TEXT,
      observed_at TEXT NOT NULL,
      UNIQUE (source, source_ref)
    );

    -- Log of import runs, so the app can show "Aldi zuletzt aktualisiert vor 3 h".
    CREATE TABLE IF NOT EXISTS import_runs (
      id INTEGER PRIMARY KEY,
      source TEXT NOT NULL,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      ok INTEGER,
      imported INTEGER NOT NULL DEFAULT 0,
      message TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_prices_product ON prices(product_id, observed_at);
    CREATE INDEX IF NOT EXISTS idx_prices_store ON prices(store_id);
    CREATE INDEX IF NOT EXISTS idx_products_name ON products(name_norm);
  `);
  return db;
}
