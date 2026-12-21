import { DatabaseSync } from 'node:sqlite';
import { hashToken } from './auth.js';

export function openDb(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS lists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      location_label TEXT,
      location_lat REAL,
      location_lng REAL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS list_members (
      list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (list_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      quantity TEXT,
      checked INTEGER NOT NULL DEFAULT 0,
      position INTEGER NOT NULL DEFAULT 0,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invites (
      code TEXT PRIMARY KEY,
      list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_items_list ON items(list_id);
    CREATE INDEX IF NOT EXISTS idx_members_user ON list_members(user_id);
  `);

  // Live-Abhaken: wer hat den Artikel abgehakt und wann (für ältere Datenbanken nachrüsten).
  const itemCols = new Set(db.prepare('PRAGMA table_info(items)').all().map((c) => c.name));
  if (!itemCols.has('checked_by')) db.exec('ALTER TABLE items ADD COLUMN checked_by TEXT REFERENCES users(id) ON DELETE SET NULL');
  if (!itemCols.has('checked_at')) db.exec('ALTER TABLE items ADD COLUMN checked_at TEXT');
  // Anmeldungen: zuletzt benutzt (für den Ablauf) und Token nur noch als Hash speichern.
  const sessionCols = new Set(db.prepare('PRAGMA table_info(sessions)').all().map((c) => c.name));
  if (!sessionCols.has('last_used_at')) {
    db.exec("ALTER TABLE sessions ADD COLUMN last_used_at TEXT");
    db.exec('UPDATE sessions SET last_used_at = created_at');
  }
  // Alte Tokens (43 Zeichen base64url) in SHA-256-Hashes (64 Hex-Zeichen) umwandeln; Nutzer bleiben angemeldet.
  const plain = db.prepare('SELECT token FROM sessions WHERE length(token) != 64').all();
  if (plain.length) {
    const update = db.prepare('UPDATE sessions SET token = ? WHERE token = ?');
    db.exec('BEGIN');
    try {
      for (const { token } of plain) update.run(hashToken(token), token);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
  return db;
}
