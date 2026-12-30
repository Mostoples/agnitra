import { latLngToCell, cellToParent, gridDisk } from 'h3-js';
import { db, addPoints } from './db.js';
import { scoreReading, explain } from './risk.js';
import { RISK_LEVELS, PLANS } from './plans.js';

export const NODE_RES = 9;
export const SECTOR_RES = 7;

export function cellsFor(lat, lng) {
  const h3_cell = latLngToCell(lat, lng, NODE_RES);
  return { h3_cell, h3_sector: cellToParent(h3_cell, SECTOR_RES) };
}

// ---- Realtime (Server-Sent Events) ---------------------------------------
const listeners = new Set();
export function subscribe(res) { listeners.add(res); return () => listeners.delete(res); }
export function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of listeners) res.write(msg);
}

// ---- Ingest --------------------------------------------------------------
const FIELDS = ['t_surface', 't_30', 't_60', 't_100', 'soil_moisture', 'water_table', 'co_ppm', 'ch4_ppm', 'battery'];
const insertReading = db.prepare(`INSERT INTO readings (node_id, ts, ${FIELDS.join(',')}, risk_score, risk_level)
  VALUES (@node_id, @ts, ${FIELDS.map((f) => '@' + f).join(',')}, @risk_score, @risk_level)`);

export function ingestReadings(node, rows) {
  const accepted = [];
  db.transaction(() => {
    for (const raw of rows) {
      const r = { node_id: node.id };
      for (const f of FIELDS) {
        const v = raw[f];
        r[f] = v === undefined || v === null || v === '' ? null : Number(v);
        if (r[f] !== null && !Number.isFinite(r[f])) r[f] = null;
      }
      const ts = raw.ts ? new Date(raw.ts) : new Date();
      if (Number.isNaN(ts.getTime()) || ts.getTime() > Date.now() + 5 * 60_000) continue; // tolak waktu rusak/masa depan
      r.ts = ts.toISOString();
      Object.assign(r, scoreReading(r));
      insertReading.run(r);
      accepted.push(r);
    }
    if (accepted.length) {
      const lastTs = accepted.map((r) => r.ts).sort().at(-1);
      db.prepare('UPDATE nodes SET last_seen = MAX(COALESCE(last_seen, ?), ?) WHERE id = ?').run(lastTs, lastTs, node.id);
    }
  })();

  const latest = accepted.sort((a, b) => a.ts.localeCompare(b.ts)).at(-1);
  if (latest) {
    updateAlerts(node, latest);
    broadcast('reading', { node_id: node.id, sector: node.h3_sector, is_public: !!node.is_public, ts: latest.ts, risk_score: latest.risk_score, risk_level: latest.risk_level });
  }
  return accepted.length;
}

function updateAlerts(node, r) {
  const open = db.prepare('SELECT * FROM alerts WHERE node_id = ? AND resolved_at IS NULL ORDER BY level DESC LIMIT 1').get(node.id);
  if (r.risk_level >= 2 && (!open || r.risk_level > open.level)) {
    const lv = RISK_LEVELS[r.risk_level];
    const message = `${lv.name}: ${node.name} — ${explain(r)}. ${lv.action}`;
    const info = db.prepare('INSERT INTO alerts (node_id, h3_sector, level, message, ts) VALUES (?,?,?,?,?)')
      .run(node.id, node.h3_sector, r.risk_level, message, r.ts);
    broadcast('alert', { id: info.lastInsertRowid, node_id: node.id, sector: node.h3_sector, level: r.risk_level, message, ts: r.ts });
  } else if (open && r.risk_level === 0) {
    db.prepare('UPDATE alerts SET resolved_at = ? WHERE node_id = ? AND resolved_at IS NULL').run(r.ts, node.id);
  }
}

// ---- Query helpers -------------------------------------------------------
// Bacaan terakhir per node (memakai indeks node_id, ts).
export function latestReadings(where = '1=1', params = []) {
  return db.prepare(`
    SELECT n.id, n.name, n.lat, n.lng, n.h3_cell, n.h3_sector, n.is_public, n.owner_id, n.last_seen,
           r.ts, r.t_surface, r.t_30, r.t_60, r.t_100, r.soil_moisture, r.water_table, r.co_ppm, r.ch4_ppm,
           r.battery, r.risk_score, r.risk_level
    FROM nodes n
    LEFT JOIN readings r ON r.id = (SELECT id FROM readings WHERE node_id = n.id ORDER BY ts DESC LIMIT 1)
    WHERE ${where}`).all(...params);
}

const STALE_MS = 3 * 3600_000;
export const INSTALLED = "NOT (n.lat = 0 AND n.lng = 0)";
export const isOnline = (n) => n.last_seen && Date.now() - new Date(n.last_seen).getTime() < STALE_MS;

// Agregasi sektor H3 res-7. Data node privat tidak dibuka, tetapi status Siaga/Awas
// dari node privat tetap menaikkan status sektor demi keselamatan publik.
export function sectorSummary() {
  const nodes = latestReadings(INSTALLED);
  const map = new Map();
  for (const n of nodes) {
    if (!map.has(n.h3_sector)) map.set(n.h3_sector, { cell: n.h3_sector, level: 0, score: 0, public_nodes: 0, private_nodes: 0, online: 0, last_ts: null, private_override: false });
    const s = map.get(n.h3_sector);
    n.is_public ? s.public_nodes++ : s.private_nodes++;
    if (!isOnline(n) || n.risk_level == null) continue;
    s.online++;
    if (n.is_public) {
      s.level = Math.max(s.level, n.risk_level);
      s.score = Math.max(s.score, n.risk_score);
    } else if (n.risk_level >= 2 && n.risk_level > s.level) {
      s.level = n.risk_level;
      s.private_override = true;
    }
    if (!s.last_ts || n.ts > s.last_ts) s.last_ts = n.ts;
  }
  return [...map.values()];
}

export function canSeeNode(user, node) {
  if (node.is_public) return true;
  if (!user) return false;
  return user.role === 'superadmin' || node.owner_id === user.id;
}

export function historyWindowFor(user, plan, node) {
  if (user && (user.role === 'superadmin' || node.owner_id === user.id)) return Infinity;
  return plan.historyDays ?? PLANS.free.historyDays;
}

const BUCKETS = { raw: null, hour: 13, day: 10 };
export function queryHistory(nodeIds, from, to, bucket = 'hour') {
  const len = BUCKETS[bucket] ?? 13;
  const ph = nodeIds.map(() => '?').join(',');
  if (!len) {
    return db.prepare(`SELECT node_id, ts, t_surface, t_30, t_60, t_100, soil_moisture, water_table, co_ppm, ch4_ppm, battery, risk_score, risk_level
      FROM readings WHERE node_id IN (${ph}) AND ts >= ? AND ts <= ? ORDER BY ts LIMIT 50000`).all(...nodeIds, from, to);
  }
  const avg = (f) => `ROUND(AVG(${f}), 2) AS ${f}`;
  return db.prepare(`SELECT node_id, substr(ts, 1, ${len}) AS bucket, MIN(ts) AS ts,
      ${['t_surface', 't_30', 't_60', 't_100', 'soil_moisture', 'water_table', 'co_ppm', 'ch4_ppm', 'battery'].map(avg).join(', ')},
      ROUND(MAX(risk_score), 1) AS risk_score, MAX(risk_level) AS risk_level, COUNT(*) AS samples
    FROM readings WHERE node_id IN (${ph}) AND ts >= ? AND ts <= ?
    GROUP BY node_id, bucket ORDER BY bucket LIMIT 50000`).all(...nodeIds, from, to);
}

export function toCsv(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

// ---- Perangkat peringatan pemukiman --------------------------------------
export function gatewayWarning(gw) {
  const sectors = new Set(gridDisk(cellToParent(gw.h3_cell, SECTOR_RES), gw.radius_k));
  const affected = sectorSummary().filter((s) => sectors.has(s.cell) && s.level > 0);
  const level = affected.reduce((m, s) => Math.max(m, s.level), 0);
  const lv = RISK_LEVELS[level];
  const alerts = db.prepare(`SELECT level, message, ts FROM alerts WHERE resolved_at IS NULL AND h3_sector IN (${[...sectors].map(() => '?').join(',')}) ORDER BY level DESC, ts DESC LIMIT 5`).all(...sectors);
  return {
    gateway: gw.id, level, status: lv.name, color: lv.color, action: lv.action,
    sectors_watched: sectors.size, sectors_affected: affected.map((s) => ({ cell: s.cell, level: s.level })),
    alerts, ts: new Date().toISOString(),
  };
}

// ---- Poin harian untuk node publik ---------------------------------------
export function accruePublicNodePoints() {
  const today = new Date().toISOString().slice(0, 10);
  const nodes = db.prepare(`SELECT n.id, n.owner_id, u.plan FROM nodes n JOIN users u ON u.id = n.owner_id
    WHERE n.is_public = 1 AND n.last_seen >= ?`).all(new Date(Date.now() - 864e5).toISOString());
  let credited = 0;
  for (const n of nodes) {
    const reason = `Node publik online ${n.id} (${today})`;
    if (db.prepare('SELECT 1 FROM points_ledger WHERE user_id = ? AND reason = ?').get(n.owner_id, reason)) continue;
    addPoints(n.owner_id, n.plan === 'mitra' || n.plan === 'instansi' ? 20 : 10, reason);
    credited++;
  }
  return credited;
}
