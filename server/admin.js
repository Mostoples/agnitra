import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { db, addPoints } from './db.js';
import { PLANS } from './plans.js';
import { requireRole, newApiKey, hashKey } from './auth.js';
import { cellsFor, latestReadings, queryHistory, toCsv, isOnline, sectorSummary } from './services.js';
import { explain } from './risk.js';

// Semua rute di sini hanya untuk super admin.
export const admin = express.Router();
admin.use(requireRole('superadmin'));

const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

admin.get('/overview', (_req, res) => {
  const count = (sql, ...p) => db.prepare(sql).get(...p).c;
  const sectors = sectorSummary();
  const nodes = latestReadings();
  res.json({
    users: count('SELECT COUNT(*) c FROM users'),
    users_by_role: db.prepare('SELECT role, COUNT(*) c FROM users GROUP BY role').all(),
    users_by_plan: db.prepare('SELECT plan, COUNT(*) c FROM users GROUP BY plan').all(),
    nodes: nodes.length,
    nodes_online: nodes.filter(isOnline).length,
    nodes_public: nodes.filter((n) => n.is_public).length,
    sectors: sectors.length,
    sectors_by_level: [0, 1, 2, 3].map((l) => sectors.filter((s) => s.level === l).length),
    readings: count('SELECT COUNT(*) c FROM readings'),
    first_reading: db.prepare('SELECT MIN(ts) t FROM readings').get().t,
    db_mb: Math.round((fs.statSync(db.name).size / 1048576) * 10) / 10,
    open_alerts: count('SELECT COUNT(*) c FROM alerts WHERE resolved_at IS NULL'),
    pending_reports: count("SELECT COUNT(*) c FROM reports WHERE status = 'pending'"),
    revenue: db.prepare("SELECT kind, SUM(amount) s, COUNT(*) c FROM payments WHERE status = 'paid' GROUP BY kind").all(),
    readings_per_day: db.prepare(`SELECT substr(ts,1,10) d, COUNT(*) c, MAX(risk_level) max_level FROM readings
      WHERE ts >= ? GROUP BY d ORDER BY d`).all(new Date(Date.now() - 30 * 864e5).toISOString()),
  });
});

// ---- Pengguna --------------------------------------------------------------
admin.get('/users', (req, res) => {
  const q = `%${req.query.q || ''}%`;
  res.json(db.prepare(`SELECT u.id, u.email, u.name, u.role, u.plan, u.plan_until, u.points, u.created_at,
      (SELECT COUNT(*) FROM nodes n WHERE n.owner_id = u.id) AS nodes
    FROM users u WHERE u.email LIKE ? OR u.name LIKE ? ORDER BY u.id DESC LIMIT 500`).all(q, q));
});

admin.patch('/users/:id', (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!u) return bad(res, 'Pengguna tidak ditemukan.', 404);
  const role = ['public', 'owner', 'superadmin'].includes(req.body.role) ? req.body.role : u.role;
  const plan = PLANS[req.body.plan] ? req.body.plan : u.plan;
  const until = req.body.plan_until === undefined ? u.plan_until : req.body.plan_until || null;
  if (u.id === req.user.id && role !== 'superadmin') return bad(res, 'Tidak bisa menurunkan peran akun sendiri.');
  db.prepare('UPDATE users SET role = ?, plan = ?, plan_until = ? WHERE id = ?').run(role, plan, until, u.id);
  if (Number.isInteger(req.body.points_delta) && req.body.points_delta) addPoints(u.id, req.body.points_delta, req.body.points_reason || 'Penyesuaian admin');
  res.json({ ok: true });
});

// ---- Node ------------------------------------------------------------------
admin.get('/nodes', (_req, res) => {
  const owners = new Map(db.prepare('SELECT id, email FROM users').all().map((u) => [u.id, u.email]));
  res.json(latestReadings().map((n) => ({
    ...n, is_public: !!n.is_public, online: !!isOnline(n), owner_email: owners.get(n.owner_id) || null,
    explanation: n.risk_level != null ? explain(n) : null,
    readings: db.prepare('SELECT COUNT(*) c FROM readings WHERE node_id = ?').get(n.id).c,
  })));
});

admin.post('/nodes', (req, res) => {
  const lat = Number(req.body.lat), lng = Number(req.body.lng);
  if (!req.body.name || !Number.isFinite(lat) || !Number.isFinite(lng)) return bad(res, 'Nama dan koordinat wajib diisi.');
  const id = (req.body.id || 'AGN-' + crypto.randomBytes(2).toString('hex')).toUpperCase();
  if (db.prepare('SELECT 1 FROM nodes WHERE id = ?').get(id)) return bad(res, 'ID node sudah dipakai.');
  const owner = req.body.owner_email ? db.prepare('SELECT id FROM users WHERE email = ?').get(req.body.owner_email.toLowerCase()) : null;
  if (req.body.owner_email && !owner) return bad(res, 'Email pemilik tidak ditemukan.');
  const key = newApiKey('agn');
  const claim = owner ? null : crypto.randomBytes(3).toString('hex').toUpperCase();
  const { h3_cell, h3_sector } = cellsFor(lat, lng);
  db.prepare('INSERT INTO nodes (id, owner_id, name, lat, lng, h3_cell, h3_sector, is_public, api_key_hash, claim_code) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(id, owner?.id || null, String(req.body.name).slice(0, 80), lat, lng, h3_cell, h3_sector, req.body.is_public === false ? 0 : 1, hashKey(key), claim);
  if (owner) db.prepare("UPDATE users SET role = 'owner' WHERE id = ? AND role = 'public'").run(owner.id);
  res.json({ id, api_key: key, claim_code: claim, h3_cell, h3_sector });
});

admin.delete('/nodes/:id', (req, res) => {
  const info = db.prepare('DELETE FROM nodes WHERE id = ?').run(req.params.id);
  info.changes ? res.json({ ok: true }) : bad(res, 'Node tidak ditemukan.', 404);
});

// ---- Data historis -----------------------------------------------------------
function historyParams(req) {
  const ids = String(req.query.nodes || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 50);
  const from = req.query.from ? new Date(req.query.from).toISOString() : new Date(Date.now() - 7 * 864e5).toISOString();
  const to = req.query.to ? new Date(new Date(req.query.to).getTime() + (req.query.to.length <= 10 ? 864e5 - 1 : 0)).toISOString() : new Date().toISOString();
  return { ids, from, to, bucket: ['raw', 'hour', 'day'].includes(req.query.bucket) ? req.query.bucket : 'hour' };
}

admin.get('/history', (req, res) => {
  const { ids, from, to, bucket } = historyParams(req);
  if (!ids.length) return bad(res, 'Pilih minimal satu node.');
  res.json({ from, to, bucket, rows: queryHistory(ids, from, to, bucket) });
});

admin.get('/export.csv', (req, res) => {
  const { ids, from, to, bucket } = historyParams(req);
  const nodeIds = ids.length ? ids : db.prepare('SELECT id FROM nodes').all().map((n) => n.id);
  res.type('text/csv').attachment(`agnitra_${from.slice(0, 10)}_${to.slice(0, 10)}_${bucket}.csv`).send(toCsv(queryHistory(nodeIds, from, to, bucket)));
});

admin.get('/alerts', (req, res) => {
  const { from, to } = historyParams(req);
  const level = Number(req.query.min_level) || 0;
  res.json(db.prepare(`SELECT a.*, n.name AS node_name FROM alerts a JOIN nodes n ON n.id = a.node_id
    WHERE a.ts >= ? AND a.ts <= ? AND a.level >= ? ORDER BY a.ts DESC LIMIT 1000`).all(from, to, level));
});

// ---- Laporan warga -----------------------------------------------------------
admin.get('/reports', (_req, res) => {
  res.json(db.prepare(`SELECT r.*, u.email FROM reports r LEFT JOIN users u ON u.id = r.user_id ORDER BY r.status = 'pending' DESC, r.ts DESC LIMIT 300`).all());
});

admin.patch('/reports/:id', (req, res) => {
  const r = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!r) return bad(res, 'Laporan tidak ditemukan.', 404);
  if (!['verified', 'rejected'].includes(req.body.status)) return bad(res, 'Status tidak valid.');
  db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(req.body.status, r.id);
  if (req.body.status === 'verified' && r.status !== 'verified' && r.user_id) addPoints(r.user_id, 25, `Laporan #${r.id} terverifikasi`);
  res.json({ ok: true });
});

// ---- Pembayaran, iklan, gateway --------------------------------------------
admin.get('/payments', (_req, res) => {
  res.json(db.prepare('SELECT p.*, u.email FROM payments p LEFT JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT 500').all());
});

admin.get('/ads', (_req, res) => res.json(db.prepare('SELECT * FROM ads ORDER BY id DESC').all()));
admin.post('/ads', (req, res) => {
  const { title, body, cta, url } = req.body;
  if (!title || !body || !url) return bad(res, 'Judul, isi, dan URL wajib diisi.');
  res.json({ id: db.prepare('INSERT INTO ads (title, body, cta, url) VALUES (?,?,?,?)').run(title, body, cta || 'Lihat', url).lastInsertRowid });
});
admin.patch('/ads/:id', (req, res) => {
  db.prepare('UPDATE ads SET active = ? WHERE id = ?').run(req.body.active ? 1 : 0, req.params.id);
  res.json({ ok: true });
});
admin.delete('/ads/:id', (req, res) => { db.prepare('DELETE FROM ads WHERE id = ?').run(req.params.id); res.json({ ok: true }); });
