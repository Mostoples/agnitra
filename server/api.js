import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { cellToBoundary, isValidCell, cellToParent } from 'h3-js';
import { db, addPoints } from './db.js';
import { PLANS, OFFERS, POINTS, RISK_LEVELS } from './plans.js';
import {
  issueSession, clearSession, requireLogin, requireRole, publicUser, verifyGoogleIdToken, verifyFirebaseIdToken, newApiKey, hashKey,
} from './auth.js';
import {
  cellsFor, ingestReadings, latestReadings, sectorSummary, canSeeNode, historyWindowFor, queryHistory, toCsv,
  gatewayWarning, subscribe, isOnline, INSTALLED,
} from './services.js';
import { askAtlas, atlasAvailable } from './atlas.js';
import { explain } from './risk.js';

export const api = express.Router();
const DEMO_LOGIN = process.env.ALLOW_DEMO_LOGIN ? process.env.ALLOW_DEMO_LOGIN === 'true' : process.env.NODE_ENV !== 'production';
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((e) => e.trim()).filter(Boolean);
const SANDBOX_PAY = process.env.PAYMENT_MODE !== 'live';

const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const isoDaysAgo = (d) => new Date(Date.now() - d * 864e5).toISOString();

// ======================= Konfigurasi & sesi =================================
api.get('/config', (_req, res) => res.json({
  plans: PLANS, offers: OFFERS, points: POINTS, risk_levels: RISK_LEVELS,
  google_client_id: process.env.GOOGLE_CLIENT_ID || null, demo_login: DEMO_LOGIN,
  // Konfigurasi web Firebase memang publik (bukan rahasia); keamanan ada di verifikasi token di server.
  firebase: process.env.FIREBASE_PROJECT_ID ? {
    apiKey: process.env.FIREBASE_API_KEY, authDomain: process.env.FIREBASE_AUTH_DOMAIN, projectId: process.env.FIREBASE_PROJECT_ID,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET, messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID, appId: process.env.FIREBASE_APP_ID,
  } : null,
  atlas: atlasAvailable(), sandbox_payment: SANDBOX_PAY,
}));

api.get('/me', (req, res) => res.json({ user: publicUser(req.user) }));

function upsertGoogleUser({ sub, email, name, picture }) {
  let user = db.prepare('SELECT * FROM users WHERE google_sub = ? OR email = ?').get(sub, email);
  if (!user) {
    const id = db.prepare('INSERT INTO users (email, name, google_sub, avatar) VALUES (?,?,?,?)').run(email, name, sub, picture || null).lastInsertRowid;
    addPoints(id, 20, 'Bergabung dengan Agnitra');
  } else if (!user.google_sub) {
    db.prepare('UPDATE users SET google_sub = ?, avatar = COALESCE(avatar, ?) WHERE id = ?').run(sub, picture || null, user.id);
  }
  if (ADMIN_EMAILS.includes(email.toLowerCase()) && !sub.startsWith('demo-')) {
    db.prepare("UPDATE users SET role = 'superadmin', plan = 'instansi' WHERE email = ?").run(email);
  }
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email);
}

api.post('/auth/google', async (req, res) => {
  try {
    let profile;
    if (process.env.FIREBASE_PROJECT_ID && req.body.firebase_token) profile = await verifyFirebaseIdToken(req.body.firebase_token);
    else if (process.env.GOOGLE_CLIENT_ID && req.body.credential) profile = await verifyGoogleIdToken(req.body.credential);
    else return bad(res, 'Login Google belum dikonfigurasi.');
    const user = upsertGoogleUser(profile);
    issueSession(res, user);
    res.json({ user: publicUser(user) });
  } catch (e) { bad(res, e.message, 401); }
});

// Mode pengembangan: meniru login Google tanpa Client ID.
api.post('/auth/demo-google', (req, res) => {
  if (!DEMO_LOGIN) return bad(res, 'Login demo dimatikan.', 403);
  const email = String(req.body.email || 'warga.demo@gmail.com').toLowerCase();
  const user = upsertGoogleUser({ sub: 'demo-' + email, email, name: req.body.name || email.split('@')[0] });
  issueSession(res, user);
  res.json({ user: publicUser(user) });
});

api.post('/auth/login', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(req.body.email || '').toLowerCase());
  if (!user?.password_hash || !bcrypt.compareSync(String(req.body.password || ''), user.password_hash)) {
    return bad(res, 'Email atau kata sandi salah.', 401);
  }
  issueSession(res, user);
  res.json({ user: publicUser(user) });
});

api.post('/auth/register', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 8) return bad(res, 'Nama, email, dan kata sandi (min. 8 karakter) wajib diisi.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email.toLowerCase())) return bad(res, 'Email sudah terdaftar.');
  const id = db.prepare('INSERT INTO users (email, name, password_hash) VALUES (?,?,?)')
    .run(email.toLowerCase(), name, bcrypt.hashSync(password, 10)).lastInsertRowid;
  addPoints(id, 20, 'Bergabung dengan Agnitra');
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  issueSession(res, user);
  res.json({ user: publicUser(user) });
});

api.post('/auth/logout', (_req, res) => { clearSession(res); res.json({ ok: true }); });

// ======================= Peta & data publik ================================
api.get('/stream', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  res.write('retry: 5000\n\n');
  const off = subscribe(res);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); off(); });
});

api.get('/stats', (_req, res) => {
  const sectors = sectorSummary();
  res.json({
    nodes: db.prepare('SELECT COUNT(*) c FROM nodes').get().c,
    public_nodes: db.prepare('SELECT COUNT(*) c FROM nodes WHERE is_public = 1').get().c,
    sectors: sectors.length,
    readings: db.prepare('SELECT COUNT(*) c FROM readings').get().c,
    sectors_alert: sectors.filter((s) => s.level >= 2).length,
    donations: db.prepare("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE kind='donation' AND status='paid'").get().s,
  });
});

// Peta heksagon Indonesia (H3 res-5) untuk hero 3D landing, ditimpa status live sektor res-7.
let hexBase = null;
api.get('/hexmap', (_req, res) => {
  hexBase ??= JSON.parse(fs.readFileSync(new URL('./data/indonesia-h3-r5.json', import.meta.url), 'utf8'));
  const live = new Map();
  for (const s of sectorSummary()) {
    const p = cellToParent(s.cell, hexBase.res);
    live.set(p, Math.max(live.get(p) ?? 0, s.level));
  }
  // Satu titik paling berisiko per wilayah (berjarak >1,5°) agar kartu tidak bertumpuk.
  const top = [];
  for (const n of latestReadings(`n.is_public = 1 AND ${INSTALLED}`).filter((x) => x.risk_score != null).sort((a, b) => b.risk_score - a.risk_score)) {
    if (top.length < 3 && top.every((t) => Math.hypot(t.lat - n.lat, t.lng - n.lng) > 1.5)) top.push(n);
  }
  const hotspots = top.map((n) => ({ lat: n.lat, lng: n.lng, name: n.name, id: n.id, level: n.risk_level, score: n.risk_score, t_100: n.t_100, co_ppm: n.co_ppm }));
  res.set('Cache-Control', 'public, max-age=60');
  res.json({
    cells: hexBase.cells.map(([h, lat, lng, peat]) => [lat, lng, peat, live.has(h) ? live.get(h) : -1]),
    hotspots,
  });
});

api.get('/map/sectors', (_req, res) => {
  res.json(sectorSummary().map((s) => ({ ...s, boundary: cellToBoundary(s.cell) })));
});

api.get('/map/nodes', (req, res) => {
  const rows = latestReadings(INSTALLED).filter((n) => canSeeNode(req.user, n));
  res.json(rows.map((n) => ({
    ...n, is_public: !!n.is_public, online: !!isOnline(n),
    mine: !!req.user && n.owner_id === req.user.id, owner_id: undefined,
    explanation: n.risk_level != null ? explain(n) : null,
  })));
});

api.get('/sectors/:cell', (req, res) => {
  const { cell } = req.params;
  if (!isValidCell(cell)) return bad(res, 'Sel H3 tidak valid.');
  const summary = sectorSummary().find((s) => s.cell === cell) || { cell, level: 0, public_nodes: 0, private_nodes: 0 };
  const nodes = latestReadings('n.h3_sector = ?', [cell]).filter((n) => canSeeNode(req.user, n))
    .map((n) => ({ id: n.id, name: n.name, risk_level: n.risk_level, risk_score: n.risk_score, ts: n.ts, online: !!isOnline(n), is_public: !!n.is_public }));
  const alerts = db.prepare('SELECT level, message, ts, resolved_at FROM alerts WHERE h3_sector = ? ORDER BY ts DESC LIMIT 10').all(cell)
    .map((a) => (summary.private_override && !nodes.length ? { ...a, message: `${RISK_LEVELS[a.level].name}: terdeteksi oleh node privat di sektor ini.` } : a));
  const reports = db.prepare("SELECT kind, note, status, ts FROM reports WHERE h3_sector = ? AND status != 'rejected' ORDER BY ts DESC LIMIT 5").all(cell);
  res.json({ ...summary, boundary: cellToBoundary(cell), nodes, alerts, reports, watched: req.user ? JSON.parse(req.user.watch_cells).includes(cell) : false });
});

api.get('/alerts/active', (req, res) => {
  const rows = db.prepare(`SELECT a.id, a.node_id, a.h3_sector, a.level, a.message, a.ts, n.is_public, n.owner_id
    FROM alerts a JOIN nodes n ON n.id = a.node_id WHERE a.resolved_at IS NULL ORDER BY a.level DESC, a.ts DESC LIMIT 50`).all();
  res.json(rows.map((a) => canSeeNode(req.user, a)
    ? { ...a, owner_id: undefined }
    : { id: a.id, h3_sector: a.h3_sector, level: a.level, ts: a.ts, message: `${RISK_LEVELS[a.level].name}: terdeteksi oleh node privat di sektor ini.` }));
});

api.get('/nodes/:id/history', (req, res) => {
  const node = db.prepare('SELECT * FROM nodes WHERE id = ?').get(req.params.id);
  if (!node || !canSeeNode(req.user, node)) return bad(res, 'Node tidak ditemukan.', 404);
  const window = historyWindowFor(req.user, req.plan, node);
  const earliest = window === Infinity ? '0000' : isoDaysAgo(window);
  const from = [req.query.from || isoDaysAgo(2), earliest].sort().at(-1);
  const to = req.query.to || new Date().toISOString();
  const rows = queryHistory([node.id], from, to, req.query.bucket || 'hour');
  if (req.query.format === 'csv') {
    if (!req.plan.export && !(req.user && node.owner_id === req.user.id)) return bad(res, 'Unduh CSV tersedia mulai paket Warga+.', 402);
    res.type('text/csv').attachment(`agnitra_${node.id}.csv`).send(toCsv(rows));
    return;
  }
  res.json({ node: { id: node.id, name: node.name, is_public: !!node.is_public }, from, to, limited_days: window === Infinity ? null : window, rows });
});

api.post('/watch', requireLogin, (req, res) => {
  const { cell } = req.body;
  if (!isValidCell(cell)) return bad(res, 'Sel H3 tidak valid.');
  const cells = new Set(JSON.parse(req.user.watch_cells));
  if (cells.has(cell)) cells.delete(cell);
  else {
    if (cells.size >= req.plan.watchCells) return bad(res, `Paket ${req.plan.name} hanya bisa memantau ${req.plan.watchCells} sektor. Tingkatkan langganan untuk lebih banyak.`, 402);
    cells.add(cell);
  }
  db.prepare('UPDATE users SET watch_cells = ? WHERE id = ?').run(JSON.stringify([...cells]), req.user.id);
  res.json({ watch_cells: [...cells] });
});

api.post('/reports', requireLogin, (req, res) => {
  const lat = Number(req.body.lat), lng = Number(req.body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return bad(res, 'Lokasi tidak valid.');
  const kind = ['asap', 'api', 'bau_gambut', 'lainnya'].includes(req.body.kind) ? req.body.kind : 'lainnya';
  const { h3_sector } = cellsFor(lat, lng);
  db.prepare('INSERT INTO reports (user_id, lat, lng, h3_sector, kind, note) VALUES (?,?,?,?,?,?)')
    .run(req.user.id, lat, lng, h3_sector, kind, String(req.body.note || '').slice(0, 500));
  addPoints(req.user.id, 2, 'Mengirim laporan lapangan');
  res.json({ ok: true, message: 'Laporan terkirim. Anda mendapat +2 poin, dan +25 jika terverifikasi petugas.' });
});

api.get('/ads/next', (req, res) => {
  if (!req.plan.ads) return res.json(null);
  res.json(db.prepare('SELECT id, title, body, cta, url FROM ads WHERE active = 1 ORDER BY RANDOM() LIMIT 1').get() || null);
});

api.get('/donations/recent', (_req, res) => {
  res.json(db.prepare("SELECT COALESCE(donor_name, 'Anonim') AS name, amount, message, ts FROM payments WHERE kind = 'donation' AND status = 'paid' ORDER BY ts DESC LIMIT 12").all());
});

// Model 3D Sketchfab untuk landing page. Token tetap di server.
let sketchfabCache = null;
api.get('/sketchfab/model', async (_req, res) => {
  if (sketchfabCache) return res.json(sketchfabCache);
  const headers = process.env.SKETCHFAB_API_TOKEN ? { Authorization: `Token ${process.env.SKETCHFAB_API_TOKEN}` } : {};
  const pick = (m) => (m ? { uid: m.uid, name: m.name, author: m.user?.displayName, url: m.viewerUrl } : null);
  // Default: "Layers Of Soil" (dipilih manual karena pencarian bebas sering tidak relevan).
  // Set SKETCHFAB_MODEL_UID untuk mengganti, atau SKETCHFAB_MODEL_UID=search untuk memakai SKETCHFAB_QUERY.
  const uid = process.env.SKETCHFAB_MODEL_UID || '83bbff61fcd84cf99eac02dfabc06d36';
  try {
    if (uid !== 'search') {
      const r = await fetch(`https://api.sketchfab.com/v3/models/${encodeURIComponent(uid)}`, { headers });
      sketchfabCache = r.ok ? pick(await r.json()) : { uid };
    } else {
      const q = encodeURIComponent(process.env.SKETCHFAB_QUERY || 'layers of soil');
      const r = await fetch(`https://api.sketchfab.com/v3/search?type=models&q=${q}&count=6`, { headers });
      sketchfabCache = pick((await r.json()).results?.[0]);
    }
    res.json(sketchfabCache);
  } catch { res.json(null); }
});

// ======================= Ingest dari node (pusat data) =====================
api.post('/ingest', (req, res) => {
  const id = req.get('X-Node-Id') || req.body.node_id;
  const key = req.get('X-Node-Key') || req.body.key;
  const node = id && db.prepare('SELECT * FROM nodes WHERE id = ?').get(id);
  if (!node || !key || node.api_key_hash !== hashKey(key)) return bad(res, 'Node atau kunci API tidak valid.', 401);
  const rows = Array.isArray(req.body.readings) ? req.body.readings : [req.body];
  if (rows.length > 2000) return bad(res, 'Maksimal 2000 bacaan per kiriman.', 413);
  if (req.body.firmware) db.prepare('UPDATE nodes SET firmware = ? WHERE id = ?').run(String(req.body.firmware).slice(0, 40), node.id);
  res.json({ accepted: ingestReadings(node, rows) });
});

// Dipanggil berkala oleh perangkat peringatan di pemukiman.
api.get('/gateway/warning', (req, res) => {
  const id = req.get('X-Gateway-Id') || req.query.id;
  const key = req.get('X-Gateway-Key') || req.query.key;
  const gw = id && db.prepare('SELECT * FROM gateways WHERE id = ?').get(id);
  if (!gw || !key || gw.api_key_hash !== hashKey(key)) return bad(res, 'Gateway atau kunci tidak valid.', 401);
  db.prepare('UPDATE gateways SET last_seen = ? WHERE id = ?').run(new Date().toISOString(), gw.id);
  const w = gatewayWarning(gw);
  if (req.query.format === 'text') return res.type('text/plain').send(`LEVEL=${w.level};STATUS=${w.status};N=${w.sectors_affected.length}`);
  res.json(w);
});

// ======================= Area pemilik node =================================
const myNode = (req) => db.prepare('SELECT * FROM nodes WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);

api.get('/my/nodes', requireLogin, (req, res) => {
  res.json(latestReadings('n.owner_id = ?', [req.user.id]).map((n) => ({ ...n, is_public: !!n.is_public, online: !!isOnline(n), explanation: n.risk_level != null ? explain(n) : null })));
});

api.post('/my/nodes/claim', requireLogin, (req, res) => {
  const node = db.prepare('SELECT * FROM nodes WHERE id = ?').get(String(req.body.node_id || '').trim().toUpperCase());
  if (!node || !node.claim_code || node.claim_code !== String(req.body.claim_code || '').trim().toUpperCase()) return bad(res, 'ID node atau kode klaim salah.');
  if (node.owner_id) return bad(res, 'Node sudah diklaim.');
  const key = newApiKey('agn');
  db.transaction(() => {
    db.prepare('UPDATE nodes SET owner_id = ?, claim_code = NULL, api_key_hash = ? WHERE id = ?').run(req.user.id, hashKey(key), node.id);
    if (req.user.role === 'public') db.prepare("UPDATE users SET role = 'owner' WHERE id = ?").run(req.user.id);
  })();
  res.json({ ok: true, node_id: node.id, api_key: key });
});

api.patch('/my/nodes/:id', requireLogin, (req, res) => {
  const node = myNode(req);
  if (!node) return bad(res, 'Node tidak ditemukan.', 404);
  const name = req.body.name ? String(req.body.name).slice(0, 80) : node.name;
  const isPublic = req.body.is_public === undefined ? node.is_public : req.body.is_public ? 1 : 0;
  let { lat, lng } = node;
  if (req.body.lat !== undefined && req.body.lng !== undefined) {
    lat = Number(req.body.lat); lng = Number(req.body.lng);
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return bad(res, 'Koordinat tidak valid.');
  }
  const { h3_cell, h3_sector } = cellsFor(lat, lng);
  db.prepare('UPDATE nodes SET name = ?, is_public = ?, lat = ?, lng = ?, h3_cell = ?, h3_sector = ? WHERE id = ?')
    .run(name, isPublic, lat, lng, h3_cell, h3_sector, node.id);
  res.json({ ok: true });
});

api.post('/my/nodes/:id/rotate-key', requireLogin, (req, res) => {
  const node = myNode(req);
  if (!node) return bad(res, 'Node tidak ditemukan.', 404);
  const key = newApiKey('agn');
  db.prepare('UPDATE nodes SET api_key_hash = ? WHERE id = ?').run(hashKey(key), node.id);
  res.json({ api_key: key });
});

api.get('/my/gateways', requireLogin, (req, res) => {
  const rows = req.user.role === 'superadmin'
    ? db.prepare('SELECT id, name, lat, lng, radius_k, last_seen, h3_cell FROM gateways').all()
    : db.prepare('SELECT id, name, lat, lng, radius_k, last_seen, h3_cell FROM gateways WHERE owner_id = ?').all(req.user.id);
  res.json(rows.map((g) => ({ ...g, warning: gatewayWarning(g) })));
});

api.post('/my/gateways', requireLogin, (req, res) => {
  if (!['mitra', 'instansi'].includes(req.user.plan) && req.user.role !== 'superadmin') return bad(res, 'Perangkat peringatan pemukiman tersedia untuk Mitra Node dan Instansi.', 402);
  const lat = Number(req.body.lat), lng = Number(req.body.lng);
  if (!req.body.name || !Number.isFinite(lat) || !Number.isFinite(lng)) return bad(res, 'Nama dan koordinat wajib diisi.');
  const id = 'GW-' + crypto.randomBytes(3).toString('hex').toUpperCase();
  const key = newApiKey('gw');
  db.prepare('INSERT INTO gateways (id, name, lat, lng, h3_cell, radius_k, api_key_hash, owner_id) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, String(req.body.name).slice(0, 80), lat, lng, cellsFor(lat, lng).h3_cell, Math.min(5, Math.max(1, Number(req.body.radius_k) || 2)), hashKey(key), req.user.id);
  res.json({ id, api_key: key });
});

api.get('/my/points', requireLogin, (req, res) => {
  res.json({ points: req.user.points, ledger: db.prepare('SELECT delta, reason, ts FROM points_ledger WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(req.user.id) });
});

api.post('/my/points/redeem', requireLogin, (req, res) => {
  const item = POINTS.redeem.find((r) => r.key === req.body.key);
  if (!item) return bad(res, 'Hadiah tidak ditemukan.');
  if (req.user.points < item.cost) return bad(res, `Poin belum cukup (butuh ${item.cost}).`);
  db.transaction(() => {
    addPoints(req.user.id, -item.cost, `Tukar: ${item.label}`);
    if (item.key === 'warga_plus_month') extendPlan(req.user, 'warga_plus', 30);
    if (item.key === 'atlas_pack') {
      db.prepare(`INSERT INTO atlas_usage (user_id, day, count) VALUES (?, ?, -50)
        ON CONFLICT(user_id, day) DO UPDATE SET count = count - 50`).run(req.user.id, today());
    }
  })();
  res.json({ ok: true, message: `Berhasil ditukar: ${item.label}` });
});

function extendPlan(user, plan, days) {
  // Tidak menurunkan paket yang lebih tinggi; hanya memperpanjang.
  const rank = { free: 0, warga_plus: 1, mitra: 2, instansi: 3 };
  const current = db.prepare('SELECT plan, plan_until FROM users WHERE id = ?').get(user.id);
  const active = current.plan_until && new Date(current.plan_until) > new Date();
  const base = active ? new Date(current.plan_until) : new Date();
  const until = new Date(base.getTime() + days * 864e5).toISOString();
  const newPlan = active && rank[current.plan] > rank[plan] ? current.plan : plan;
  db.prepare('UPDATE users SET plan = ?, plan_until = ? WHERE id = ?').run(newPlan, until, user.id);
}

// ======================= Pembayaran (sandbox) ==============================
// Di produksi, ganti /confirm dengan webhook payment gateway (mis. Midtrans/Xendit) yang diverifikasi tanda tangannya.
api.post('/checkout', (req, res) => {
  const { kind } = req.body;
  let amount, plan = null;
  if (kind === 'subscription') {
    if (!req.user) return bad(res, 'Masuk dulu untuk berlangganan.', 401);
    plan = req.body.plan;
    if (!PLANS[plan] || plan === 'free') return bad(res, 'Paket tidak valid.');
    amount = PLANS[plan].price;
  } else if (kind === 'node') {
    if (!req.user) return bad(res, 'Masuk dulu untuk membeli node.', 401);
    const offer = OFFERS.find((o) => o.id === req.body.offer);
    if (!offer) return bad(res, 'Penawaran tidak valid.');
    plan = offer.id;
    amount = offer.price;
  } else if (kind === 'donation') {
    amount = Math.round(Number(req.body.amount));
    if (!(amount >= 5000)) return bad(res, 'Donasi minimal Rp5.000.');
  } else return bad(res, 'Jenis transaksi tidak valid.');

  const id = db.prepare('INSERT INTO payments (user_id, kind, plan, amount, donor_name, message) VALUES (?,?,?,?,?,?)')
    .run(req.user?.id || null, kind, plan, amount, req.body.donor_name ? String(req.body.donor_name).slice(0, 60) : null, req.body.message ? String(req.body.message).slice(0, 200) : null).lastInsertRowid;
  res.json({ id, amount, sandbox: SANDBOX_PAY });
});

api.post('/checkout/:id/confirm', (req, res) => {
  if (!SANDBOX_PAY) return bad(res, 'Konfirmasi manual hanya tersedia di mode sandbox.', 403);
  const p = db.prepare("SELECT * FROM payments WHERE id = ? AND status = 'pending'").get(req.params.id);
  if (!p) return bad(res, 'Transaksi tidak ditemukan.', 404);
  if (p.user_id && p.user_id !== req.user?.id) return bad(res, 'Bukan transaksi Anda.', 403);
  let result = {};
  db.transaction(() => {
    db.prepare("UPDATE payments SET status = 'paid' WHERE id = ?").run(p.id);
    const user = p.user_id && db.prepare('SELECT * FROM users WHERE id = ?').get(p.user_id);
    if (p.kind === 'subscription') extendPlan(user, p.plan, 30);
    if (p.kind === 'node') {
      // Node baru langsung milik pembeli; lokasi diatur saat pemasangan di dashboard.
      const nodeId = 'AGN-' + crypto.randomBytes(2).toString('hex').toUpperCase();
      const { h3_cell, h3_sector } = cellsFor(0, 0);
      db.prepare('INSERT INTO nodes (id, owner_id, name, lat, lng, h3_cell, h3_sector, is_public, api_key_hash) VALUES (?,?,?,?,?,?,?,1,?)')
        .run(nodeId, user.id, 'Node baru (belum dipasang)', 0, 0, h3_cell, h3_sector, hashKey(newApiKey('agn')));
      if (user.role === 'public') db.prepare("UPDATE users SET role = 'owner' WHERE id = ?").run(user.id);
      extendPlan(user, 'mitra', p.plan === 'buy_node' ? 90 : 365);
      result = { node_id: nodeId };
    }
    if (p.kind === 'donation' && user) addPoints(user.id, Math.floor(p.amount / 1000), `Donasi Rp${p.amount.toLocaleString('id-ID')}`);
  })();
  res.json({ ok: true, ...result });
});

// ======================= ATLAS AI ==========================================
const today = () => new Date().toISOString().slice(0, 10);

function atlasContext(user, question) {
  const sectors = sectorSummary();
  const lv = (l) => RISK_LEVELS[l].name;
  const byLevel = [0, 1, 2, 3].map((l) => `${lv(l)}: ${sectors.filter((s) => s.level === l).length}`).join(', ');
  const hot = latestReadings('n.is_public = 1 OR n.owner_id = ?', [user.id]).filter((n) => n.risk_level >= 1)
    .sort((a, b) => b.risk_score - a.risk_score).slice(0, 8);
  const lines = [
    `Waktu: ${new Date().toISOString()}`,
    `Jumlah sektor H3 res-7 terpantau: ${sectors.length} (${byLevel})`,
    'Node dengan risiko tertinggi:',
    ...hot.map((n) => `- ${n.id} "${n.name}" sektor ${n.h3_sector}: ${lv(n.risk_level)} skor ${n.risk_score}; ${explain(n)}; T(permukaan/-30/-60/-100)=${n.t_surface}/${n.t_30}/${n.t_60}/${n.t_100} °C, CO=${n.co_ppm} ppm, kelembapan=${n.soil_moisture}%`),
  ];
  const mine = latestReadings('n.owner_id = ?', [user.id]);
  if (mine.length) lines.push('Node milik pengguna:', ...mine.map((n) => `- ${n.id} "${n.name}" ${n.is_public ? 'publik' : 'privat'}: ${n.risk_level != null ? lv(n.risk_level) + ' skor ' + n.risk_score : 'belum ada data'}`));
  const watched = JSON.parse(user.watch_cells || '[]');
  if (watched.length) lines.push('Sektor yang dipantau pengguna:', ...watched.map((c) => `- ${c}: ${lv(sectors.find((s) => s.cell === c)?.level ?? 0)}`));

  // Jika pertanyaan menyebut ID node, sertakan tren 24 jam per jam.
  for (const id of new Set(String(question).toUpperCase().match(/AGN-[0-9A-Z]+/g) || [])) {
    const node = db.prepare('SELECT * FROM nodes WHERE id = ?').get(id);
    if (!node || !canSeeNode(user, node)) continue;
    const rows = queryHistory([id], isoDaysAgo(1), new Date().toISOString(), 'hour');
    lines.push(`Tren 24 jam ${id} (jam: skor, T-60, CO):`, rows.map((r) => `${r.bucket.slice(11)}h: ${r.risk_score}, ${r.t_60}, ${r.co_ppm}`).join(' | '));
  }
  const summary = hot.length
    ? hot.slice(0, 3).map((n) => `• ${n.name} (${n.id}): ${lv(n.risk_level)}, ${explain(n)}.`).join('\n')
    : '• Semua sektor publik dalam status Normal.';
  return { text: lines.join('\n'), summary };
}

api.post('/atlas', requireLogin, async (req, res) => {
  const limit = req.plan.atlasPerDay;
  if (!limit) return bad(res, 'ATLAS tersedia mulai paket Warga+. Tukarkan 300 poin untuk mencoba sebulan gratis.', 402);
  const question = String(req.body.question || '').trim().slice(0, 1500);
  if (!question) return bad(res, 'Pertanyaan kosong.');
  const used = db.prepare('SELECT count FROM atlas_usage WHERE user_id = ? AND day = ?').get(req.user.id, today())?.count ?? 0;
  if (used >= limit) return bad(res, `Kuota ATLAS hari ini (${limit}) sudah habis.`, 429);
  db.prepare(`INSERT INTO atlas_usage (user_id, day, count) VALUES (?, ?, 1)
    ON CONFLICT(user_id, day) DO UPDATE SET count = count + 1`).run(req.user.id, today());
  const answer = await askAtlas({ history: Array.isArray(req.body.history) ? req.body.history : [], question, context: atlasContext(req.user, question) });
  res.json({ ...answer, remaining: Math.max(0, limit - used - 1) });
});

export { requireRole };
