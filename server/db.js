import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const dataDir = process.env.DATA_DIR || (process.env.K_SERVICE ? '/tmp/agnitra' : path.join(here, '..', 'data'));
fs.mkdirSync(dataDir, { recursive: true });

export const db = new Database(process.env.DB_PATH || path.join(dataDir, 'agnitra.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT UNIQUE NOT NULL,
  name          TEXT NOT NULL,
  password_hash TEXT,
  google_sub    TEXT UNIQUE,
  avatar        TEXT,
  role          TEXT NOT NULL DEFAULT 'public' CHECK (role IN ('public','owner','superadmin')),
  plan          TEXT NOT NULL DEFAULT 'free'   CHECK (plan IN ('free','warga_plus','mitra','instansi')),
  plan_until    TEXT,
  points        INTEGER NOT NULL DEFAULT 0,
  watch_cells   TEXT NOT NULL DEFAULT '[]',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Satu node = satu tiang sensor multi-kedalaman + sensor gas laser jarak jauh.
CREATE TABLE IF NOT EXISTS nodes (
  id           TEXT PRIMARY KEY,
  owner_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name         TEXT NOT NULL,
  lat          REAL NOT NULL,
  lng          REAL NOT NULL,
  h3_cell      TEXT NOT NULL,   -- resolusi 9 (~0,1 km2), posisi node
  h3_sector    TEXT NOT NULL,   -- resolusi 7 (~5 km2), sektor peringatan dini
  is_public    INTEGER NOT NULL DEFAULT 1,
  api_key_hash TEXT NOT NULL,
  claim_code   TEXT,
  firmware     TEXT,
  installed_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen    TEXT
);
CREATE INDEX IF NOT EXISTS idx_nodes_sector ON nodes(h3_sector);
CREATE INDEX IF NOT EXISTS idx_nodes_owner  ON nodes(owner_id);

CREATE TABLE IF NOT EXISTS readings (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  node_id       TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  ts            TEXT NOT NULL,          -- ISO UTC
  t_surface     REAL,                   -- suhu permukaan (°C)
  t_30          REAL,                   -- suhu -30 cm
  t_60          REAL,                   -- suhu -60 cm
  t_100         REAL,                   -- suhu -100 cm
  soil_moisture REAL,                   -- % VWC
  water_table   REAL,                   -- muka air tanah (cm di bawah permukaan)
  co_ppm        REAL,                   -- CO dari laser gas sensing
  ch4_ppm       REAL,                   -- CH4 dari laser gas sensing
  battery       REAL,
  risk_score    REAL NOT NULL,
  risk_level    INTEGER NOT NULL        -- 0 Normal, 1 Waspada, 2 Siaga, 3 Awas
);
CREATE INDEX IF NOT EXISTS idx_readings_node_ts ON readings(node_id, ts);
CREATE INDEX IF NOT EXISTS idx_readings_ts      ON readings(ts);

CREATE TABLE IF NOT EXISTS alerts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  node_id    TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  h3_sector  TEXT NOT NULL,
  level      INTEGER NOT NULL,
  message    TEXT NOT NULL,
  ts         TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_alerts_sector ON alerts(h3_sector, resolved_at);

-- Perangkat penerima peringatan di pemukiman terdekat (sirene/LED/layar).
CREATE TABLE IF NOT EXISTS gateways (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  lat          REAL NOT NULL,
  lng          REAL NOT NULL,
  h3_cell      TEXT NOT NULL,
  radius_k     INTEGER NOT NULL DEFAULT 2,  -- jumlah cincin sektor res-7 yang dipantau
  api_key_hash TEXT NOT NULL,
  owner_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  last_seen    TEXT
);

CREATE TABLE IF NOT EXISTS reports (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  lat       REAL NOT NULL,
  lng       REAL NOT NULL,
  h3_sector TEXT NOT NULL,
  kind      TEXT NOT NULL,
  note      TEXT,
  status    TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected')),
  ts        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS points_ledger (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta   INTEGER NOT NULL,
  reason  TEXT NOT NULL,
  ts      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('subscription','donation','node')),
  plan       TEXT,
  amount     INTEGER NOT NULL,
  donor_name TEXT,
  message    TEXT,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed')),
  ts         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ads (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  title  TEXT NOT NULL,
  body   TEXT NOT NULL,
  cta    TEXT NOT NULL DEFAULT 'Lihat',
  url    TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS atlas_usage (
  user_id INTEGER NOT NULL,
  day     TEXT NOT NULL,
  count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
`);

export function addPoints(userId, delta, reason) {
  db.transaction(() => {
    db.prepare('INSERT INTO points_ledger (user_id, delta, reason) VALUES (?,?,?)').run(userId, delta, reason);
    db.prepare('UPDATE users SET points = points + ? WHERE id = ?').run(delta, userId);
  })();
}
