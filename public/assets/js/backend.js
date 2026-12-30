// Backend Agnitra tanpa server: Firebase Auth + Realtime Database, diamankan database.rules.json.
// Menyediakan antarmuka yang sama dengan API Express lama: call('/path', {method, body}).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, onAuthStateChanged, connectAuthEmulator, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, updateProfile, signOut, getAuth as getAuth2,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  getDatabase, ref, get, set, update, push, remove, query, orderByChild, equalTo, orderByKey, startAt, endAt,
  limitToLast, onValue, increment, connectDatabaseEmulator,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { PLANS, OFFERS, POINTS, RISK_LEVELS, planOf } from './plans.js';
import { scoreReading, explain } from './risk.js';

export const FIREBASE = {
  apiKey: 'AIzaSyDeiBDXnwySD8Q4ZN9204Pve4nvsnJnPr4',
  authDomain: 'agnitra-id.firebaseapp.com',
  databaseURL: 'https://agnitra-id-default-rtdb.firebaseio.com',
  projectId: 'agnitra-id',
  storageBucket: 'agnitra-id.firebasestorage.app',
  messagingSenderId: '84930181458',
  appId: '1:84930181458:web:8dacdf2cd92f7b574c628b',
};
// Email yang otomatis menjadi super admin (harus sama dengan database.rules.json).
const ADMIN_EMAILS = ['mersif.storage1@gmail.com'];
const SKETCHFAB_UID = '83bbff61fcd84cf99eac02dfabc06d36';
const STALE_MS = 3 * 3600_000;

const app = initializeApp(FIREBASE);
const auth = getAuth(app);
const db = getDatabase(app);
// Uji lokal: `firebase emulators:start` (hosting di :5000) memakai emulator Auth & Database.
const EMU = ['localhost', '127.0.0.1'].includes(location.hostname) && location.port === '5000';
if (EMU) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectDatabaseEmulator(db, '127.0.0.1', 9000); }
let h3mod = null;
const H3 = async () => (h3mod ??= await import('https://cdn.jsdelivr.net/npm/h3-js@4.1.0/+esm'));

// ---------- Utilitas ----------
const val = async (path) => (await get(ref(db, path))).val();
const fail = (msg, status = 400) => { throw Object.assign(new Error(msg), { status }); };
const nowIso = () => new Date().toISOString();
const isoDaysAgo = (d) => new Date(Date.now() - d * 864e5).toISOString();
const entries = (o) => Object.entries(o || {});
let demoOffset = 0; // Data demo digeser ke "sekarang" agar tetap tampak live.
const shift = (ts, demo) => (demo && ts ? new Date(new Date(ts).getTime() + demoOffset).toISOString() : ts);

// ---------- Sesi ----------
let profile = null;
let isAdmin = false;
export const ready = new Promise((resolve) => {
  onAuthStateChanged(auth, async (u) => {
    try {
      const cfg = await val('config');
      if (cfg?.demo_seeded_at) demoOffset = Date.now() - new Date(cfg.demo_seeded_at).getTime();
      profile = u ? await ensureProfile(u) : null;
    } catch (e) { console.warn(e); profile = null; }
    resolve();
  });
});

async function ensureProfile(u) {
  let p = await val(`users/${u.uid}`);
  if (!p) {
    p = { email: (u.email || '').toLowerCase(), name: u.displayName || (u.email || 'Pengguna').split('@')[0], avatar: u.photoURL || null,
      role: 'public', plan: 'free', points: 20, created_at: nowIso() };
    await set(ref(db, `users/${u.uid}`), p);
  }
  isAdmin = Boolean(await val(`admins/${u.uid}`));
  if (!isAdmin && u.emailVerified && ADMIN_EMAILS.includes((u.email || '').toLowerCase())) {
    await set(ref(db, `admins/${u.uid}`), true);
    isAdmin = true;
  }
  if (isAdmin && p.role !== 'superadmin') { await update(ref(db, `users/${u.uid}`), { role: 'superadmin', plan: 'instansi' }); p = await val(`users/${u.uid}`); }
  return { uid: u.uid, ...p };
}

function publicUser(u) {
  if (!u) return null;
  const plan = planOf(u);
  return {
    id: u.uid, email: u.email, name: u.name, avatar: u.avatar, role: u.role, plan: u.plan, plan_name: plan.name, plan_until: u.plan_until || null,
    points: u.points || 0, watch_cells: Object.keys(u.watch_cells || {}),
    perks: { ads: plan.ads, atlasPerDay: plan.atlasPerDay, historyDays: plan.historyDays, watchCells: plan.watchCells, export: plan.export },
  };
}
const me = () => profile;
const needLogin = () => profile || fail('Silakan masuk terlebih dahulu.', 401);
const needAdmin = () => (isAdmin ? profile : fail('Akses ditolak.', 403));
const reloadProfile = async () => { if (auth.currentUser) profile = { uid: auth.currentUser.uid, ...(await val(`users/${auth.currentUser.uid}`)) }; };

// ---------- Data node ----------
// Gabungan node yang boleh dilihat: publik (pub) + milik sendiri + semua (admin).
async function visibleNodes() {
  const [pub, status] = await Promise.all([val('pub'), val('status')]);
  const map = new Map();
  for (const [id, n] of entries(pub)) map.set(id, { id, ...n, is_public: true });
  if (profile) {
    const mine = isAdmin ? await val('nodes') : (await get(query(ref(db, 'nodes'), orderByChild('owner'), equalTo(profile.uid)))).val();
    const latestPriv = {};
    await Promise.all(entries(mine).filter(([id]) => !map.has(id)).map(async ([id]) => { latestPriv[id] = await val(`latest/${id}`); }));
    for (const [id, n] of entries(mine)) {
      const cur = map.get(id) || { id, ...n, is_public: Boolean(n.is_public), last: latestPriv[id] };
      map.set(id, { ...cur, owner: n.owner, device: n.device, mine: n.owner === profile.uid });
    }
  }
  return [...map.values()].map((n) => decorate(n, status?.[n.id]));
}

function decorate(n, st) {
  const last = n.last || {};
  const ts = shift(last.ts || st?.ts, n.demo);
  const online = Boolean(ts && Date.now() - new Date(ts).getTime() < STALE_MS);
  const r = { ...last, risk_level: last.risk_level ?? st?.level ?? null, risk_score: last.risk_score ?? st?.score ?? null };
  return {
    id: n.id, name: n.name, lat: n.lat, lng: n.lng, h3_cell: n.cell, h3_sector: n.sector, is_public: Boolean(n.is_public),
    mine: Boolean(n.mine), demo: Boolean(n.demo), owner: n.owner, online, ts, last_seen: ts,
    t_surface: last.t_surface ?? null, t_30: last.t_30 ?? null, t_60: last.t_60 ?? null, t_100: last.t_100 ?? null,
    soil_moisture: last.soil_moisture ?? null, water_table: last.water_table ?? null, co_ppm: last.co_ppm ?? null, ch4_ppm: last.ch4_ppm ?? null,
    battery: last.battery ?? null, risk_level: r.risk_level, risk_score: r.risk_score,
    explanation: last.ts ? explain(last) : null,
  };
}

// Status sektor dari /status (berisi juga node privat: datanya tersembunyi, tetapi Siaga/Awas tetap menaikkan sektor).
async function sectorSummary() {
  const [status, pub] = await Promise.all([val('status'), val('pub')]);
  const map = new Map();
  for (const [id, st] of entries(status)) {
    if (!st.sector) continue;
    if (!map.has(st.sector)) map.set(st.sector, { cell: st.sector, level: 0, score: 0, public_nodes: 0, private_nodes: 0, online: 0, last_ts: null, private_override: false });
    const s = map.get(st.sector);
    const isPub = Boolean(pub?.[id]);
    isPub ? s.public_nodes++ : s.private_nodes++;
    const ts = shift(st.ts, st.demo);
    if (!ts || Date.now() - new Date(ts).getTime() > STALE_MS) continue;
    s.online++;
    if (isPub) { s.level = Math.max(s.level, st.level); s.score = Math.max(s.score, st.score); }
    else if (st.level >= 2 && st.level > s.level) { s.level = st.level; s.private_override = true; }
    if (!s.last_ts || ts > s.last_ts) s.last_ts = ts;
  }
  return [...map.values()];
}

async function canSee(id) {
  if (await val(`pub/${id}`)) return { is_public: true };
  if (!profile) return null;
  if (isAdmin) return (await val(`nodes/${id}`)) || null;
  const n = await val(`nodes/${id}`).catch(() => null);
  return n && n.owner === profile.uid ? n : null;
}

async function history(ids, from, to, bucket = 'hour') {
  const rows = [];
  for (const id of ids) {
    const meta = (await val(`pub/${id}`)) || (await val(`nodes/${id}`).catch(() => null)) || {};
    const off = meta.demo ? demoOffset : 0;
    const q = query(ref(db, `readings/${id}`), orderByKey(),
      startAt(String(new Date(from).getTime() - off).padStart(13, '0')), endAt(String(new Date(to).getTime() - off).padStart(13, '0')));
    for (const [k, r] of entries((await get(q)).val())) rows.push({ node_id: id, ts: new Date(Number(k) + off).toISOString(), ...r });
  }
  rows.sort((a, b) => a.ts.localeCompare(b.ts));
  if (bucket === 'raw') return rows;
  const len = bucket === 'day' ? 10 : 13;
  const groups = new Map();
  for (const r of rows) {
    const key = r.node_id + '|' + r.ts.slice(0, len);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const F = ['t_surface', 't_30', 't_60', 't_100', 'soil_moisture', 'water_table', 'co_ppm', 'ch4_ppm', 'battery'];
  return [...groups.values()].map((g) => {
    const o = { node_id: g[0].node_id, bucket: g[0].ts.slice(0, len), ts: g[0].ts };
    for (const f of F) { const v = g.map((x) => x[f]).filter((x) => x != null); o[f] = v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null; }
    o.risk_score = Math.max(...g.map((x) => x.risk_score ?? 0));
    o.risk_level = Math.max(...g.map((x) => x.risk_level ?? 0));
    o.samples = g.length;
    return o;
  });
}

export function toCsv(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

async function addPoints(uid, delta, reason) {
  await update(ref(db), { [`users/${uid}/points`]: increment(delta), [`points_log/${uid}/${Date.now()}`]: { delta, reason, ts: nowIso() } });
}

async function extendPlan(uid, plan, days) {
  const rank = { free: 0, warga_plus: 1, mitra: 2, instansi: 3 };
  const u = await val(`users/${uid}`);
  const active = u.plan_until && new Date(u.plan_until) > new Date();
  const base = active ? new Date(u.plan_until) : new Date();
  await update(ref(db, `users/${uid}`), {
    plan: active && rank[u.plan] > rank[plan] ? u.plan : plan,
    plan_until: new Date(base.getTime() + days * 864e5).toISOString(),
  });
}

const randId = (n = 4) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();

// Akun perangkat (email/sandi Firebase Auth) dibuat lewat instance Firebase kedua agar sesi pengguna tidak berganti.
async function createDeviceAccount(kind, id) {
  const second = initializeApp(FIREBASE, 'device-' + Date.now());
  const a2 = getAuth2(second);
  if (EMU) connectAuthEmulator(a2, 'http://127.0.0.1:9099', { disableWarnings: true });
  const email = `${kind}-${id.toLowerCase()}-${randId(3).toLowerCase()}@device.agnitra.id`;
  const password = randId(12);
  const cred = await createUserWithEmailAndPassword(a2, email, password);
  await signOut(a2);
  return { uid: cred.user.uid, email, password };
}

// ---------- Router ----------
const routes = [];
const on = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/?]+)') + '(?:\\?(?<qs>.*))?$'), fn });

export async function call(path, opts = {}) {
  await ready;
  const method = opts.method || (opts.body ? 'POST' : 'GET');
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = path.match(r.re);
    if (!m) continue;
    const params = { ...m.groups };
    const q = Object.fromEntries(new URLSearchParams(params.qs || ''));
    try {
      return await r.fn({ params, q, body: opts.body || {} });
    } catch (e) {
      if (e.code === 'PERMISSION_DENIED' || /permission/i.test(e.message)) fail('Akses ditolak.', 403);
      throw e;
    }
  }
  fail('Endpoint tidak ditemukan.', 404);
}

export function subscribeStatus(cb) { return onValue(ref(db, 'status'), () => cb()); }

// --- konfigurasi & sesi
on('GET', '/config', async () => ({
  plans: PLANS, offers: OFFERS, points: POINTS, risk_levels: RISK_LEVELS, firebase: FIREBASE, demo_login: false,
  atlas: false, sandbox_payment: true, serverless: true,
}));
on('GET', '/me', async () => ({ user: publicUser(me()) }));
on('POST', '/auth/google', async () => {
  const cred = await signInWithPopup(auth, new GoogleAuthProvider());
  profile = await ensureProfile(cred.user);
  return { user: publicUser(profile) };
});
on('POST', '/auth/login', async ({ body }) => {
  try {
    const cred = await signInWithEmailAndPassword(auth, body.email, body.password);
    profile = await ensureProfile(cred.user);
  } catch (e) { fail(e.code === 'auth/operation-not-allowed' ? 'Login email belum diaktifkan di Firebase Console.' : 'Email atau kata sandi salah.', 401); }
  return { user: publicUser(profile) };
});
on('POST', '/auth/register', async ({ body }) => {
  if (!body.name || !body.email || !body.password || body.password.length < 8) fail('Nama, email, dan kata sandi (min. 8 karakter) wajib diisi.');
  try {
    const cred = await createUserWithEmailAndPassword(auth, body.email, body.password);
    await updateProfile(cred.user, { displayName: body.name });
    profile = await ensureProfile(cred.user);
  } catch (e) { fail(e.code === 'auth/email-already-in-use' ? 'Email sudah terdaftar.' : e.message); }
  return { user: publicUser(profile) };
});
on('POST', '/auth/logout', async () => { await signOut(auth); profile = null; return { ok: true }; });

// --- data publik
on('GET', '/stats', async () => {
  const [status, pub, meta] = await Promise.all([val('status'), val('pub'), val('meta')]);
  const sectors = await sectorSummary();
  return {
    nodes: Object.keys(status || {}).length, public_nodes: Object.keys(pub || {}).length, sectors: sectors.length,
    readings: meta?.readings_count || 0, sectors_alert: sectors.filter((s) => s.level >= 2).length, donations: meta?.donations_total || 0,
  };
});
on('GET', '/map/sectors', async () => {
  const h3 = await H3();
  return (await sectorSummary()).map((s) => ({ ...s, boundary: h3.cellToBoundary(s.cell) }));
});
// Hotspot satelit NASA FIRMS (diisi scripts/ingest-firms.js ke /sat/firms) digabung dengan status node per sektor:
//   confirmed = satelit + node Siaga/Awas; node_normal = satelit melihat api, node di sektor itu normal (api permukaan / di luar jangkauan probe);
//   no_node = satelit melihat api di sektor tanpa node; node_only = node Siaga/Awas tanpa hotspot satelit (bara bawah tanah tahap awal).
on('GET', '/map/satellite', async () => {
  const [firms, sectors] = await Promise.all([val('sat/firms'), sectorSummary()]);
  if (!firms) return { available: false, points: [], node_only: [] };
  const bySector = new Map(sectors.map((s) => [s.cell, s]));
  const fuse = (cell) => {
    const s = bySector.get(cell);
    if (!s || !(s.public_nodes + s.private_nodes)) return 'no_node';
    return s.online && s.level >= 2 ? 'confirmed' : 'node_normal';
  };
  const satSectors = firms.sectors || {};
  return {
    available: true, updated: firms.updated, latest: firms.latest, source: firms.source, sources: firms.sources, window_h: firms.window_h,
    points: (firms.points || []).map((p) => ({ ...p, fusion: fuse(p.sector) })),
    node_only: sectors.filter((s) => s.online && s.level >= 2 && !satSectors[s.cell]).map((s) => s.cell),
  };
});
on('GET', '/map/nodes', async () => (await visibleNodes()).filter((n) => !(n.lat === 0 && n.lng === 0)));
on('GET', '/hexmap', async () => {
  const [base, sectors, nodes, h3] = await Promise.all([fetch('/assets/data/indonesia-h3-r5.json').then((r) => r.json()), sectorSummary(), val('pub'), H3()]);
  const live = new Map();
  for (const s of sectors) { const p = h3.cellToParent(s.cell, base.res); live.set(p, Math.max(live.get(p) ?? 0, s.level)); }
  const status = (await val('status')) || {};
  const list = entries(nodes).map(([id, n]) => ({ id, name: n.name, lat: n.lat, lng: n.lng, level: status[id]?.level ?? 0, score: status[id]?.score ?? 0, t_100: n.last?.t_100, co_ppm: n.last?.co_ppm }))
    .sort((a, b) => b.score - a.score);
  const hotspots = [];
  for (const n of list) if (hotspots.length < 3 && hotspots.every((t) => Math.hypot(t.lat - n.lat, t.lng - n.lng) > 1.5)) hotspots.push(n);
  return { cells: base.cells.map(([hc, lat, lng, peat]) => [lat, lng, peat, live.has(hc) ? live.get(hc) : -1]), hotspots };
});
on('GET', '/sectors/:cell', async ({ params }) => {
  const h3 = await H3();
  const { cell } = params;
  if (!h3.isValidCell(cell)) fail('Sel H3 tidak valid.');
  const summary = (await sectorSummary()).find((s) => s.cell === cell) || { cell, level: 0, public_nodes: 0, private_nodes: 0 };
  const nodes = (await visibleNodes()).filter((n) => n.h3_sector === cell)
    .map((n) => ({ id: n.id, name: n.name, risk_level: n.risk_level, risk_score: n.risk_score, ts: n.ts, online: n.online, is_public: n.is_public }));
  const alerts = entries((await get(query(ref(db, 'alerts'), orderByChild('sector'), equalTo(cell)))).val())
    .map(([, a]) => ({ ...a, ts: shift(a.ts, a.demo), resolved_at: shift(a.resolved_at, a.demo) })).sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 10);
  const reports = entries((await get(query(ref(db, 'reports'), orderByChild('sector'), equalTo(cell)))).val())
    .map(([, r]) => r).filter((r) => r.status !== 'rejected').slice(-5).reverse();
  return { ...summary, boundary: h3.cellToBoundary(cell), nodes, alerts, reports, watched: Boolean(profile?.watch_cells?.[cell]) };
});
on('GET', '/alerts/active', async () => {
  const [status, nodes] = await Promise.all([val('status'), visibleNodes()]);
  const names = new Map(nodes.map((n) => [n.id, n]));
  return entries(status).filter(([, s]) => s.level >= 2 && Date.now() - new Date(shift(s.ts, s.demo)).getTime() < STALE_MS)
    .sort(([, a], [, b]) => b.level - a.level || b.score - a.score)
    .map(([id, s]) => {
      const n = names.get(id);
      const lv = RISK_LEVELS[s.level];
      return { id, node_id: n ? id : undefined, h3_sector: s.sector, level: s.level, ts: shift(s.ts, s.demo),
        message: n ? `${lv.name}: ${n.name} — ${n.explanation}. ${lv.action}` : `${lv.name}: terdeteksi oleh node privat di sektor ini.` };
    });
});
on('GET', '/nodes/:id/history', async ({ params, q }) => {
  const meta = await canSee(params.id);
  if (!meta) fail('Node tidak ditemukan.', 404);
  const full = isAdmin || (meta.owner && meta.owner === profile?.uid);
  const plan = planOf(profile);
  const earliest = full ? '0000' : isoDaysAgo(plan.historyDays);
  const from = [q.from || isoDaysAgo(2), earliest].sort().at(-1);
  const to = q.to || nowIso();
  const rows = await history([params.id], from, to, q.bucket || 'hour');
  if (q.format === 'csv') {
    if (!plan.export && !full) fail('Unduh CSV tersedia mulai paket Warga+.', 402);
    return { csv: toCsv(rows), filename: `agnitra_${params.id}.csv` };
  }
  const n = (await val(`pub/${params.id}`)) || meta;
  return { node: { id: params.id, name: n.name, is_public: Boolean(meta.is_public) }, from, to, limited_days: full ? null : plan.historyDays, rows };
});
on('POST', '/watch', async ({ body }) => {
  const u = needLogin();
  const cells = { ...(u.watch_cells || {}) };
  if (cells[body.cell]) delete cells[body.cell];
  else {
    const plan = planOf(u);
    if (Object.keys(cells).length >= plan.watchCells) fail(`Paket ${plan.name} hanya bisa memantau ${plan.watchCells} sektor. Tingkatkan langganan untuk lebih banyak.`, 402);
    cells[body.cell] = true;
  }
  await set(ref(db, `users/${u.uid}/watch_cells`), cells);
  await reloadProfile();
  return { watch_cells: Object.keys(cells) };
});
on('POST', '/reports', async ({ body }) => {
  const u = needLogin();
  const lat = Number(body.lat), lng = Number(body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) fail('Lokasi tidak valid.');
  const h3 = await H3();
  await push(ref(db, 'reports'), {
    uid: u.uid, email: u.email, lat, lng, sector: h3.latLngToCell(lat, lng, 7),
    kind: ['asap', 'api', 'bau_gambut', 'lainnya'].includes(body.kind) ? body.kind : 'lainnya',
    note: String(body.note || '').slice(0, 500), status: 'pending', ts: nowIso(),
  });
  return { ok: true, message: 'Laporan terkirim. Anda mendapat +25 poin jika laporan terverifikasi petugas.' };
});
on('GET', '/ads/next', async () => {
  if (!planOf(profile).ads) return null;
  const ads = entries(await val('ads')).filter(([, a]) => a.active).map(([id, a]) => ({ id, ...a }));
  return ads.length ? ads[Math.floor(Math.random() * ads.length)] : null;
});
on('GET', '/donations/recent', async () => entries(await val('donations_public')).map(([, d]) => d).sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 12));
on('GET', '/sketchfab/model', async () => {
  try {
    const m = await fetch(`https://api.sketchfab.com/v3/models/${SKETCHFAB_UID}`).then((r) => r.json());
    return { uid: m.uid, name: m.name, author: m.user?.displayName, url: m.viewerUrl };
  } catch { return { uid: SKETCHFAB_UID }; }
});

// --- area pemilik node
on('GET', '/my/nodes', async () => { const u = needLogin(); return (await visibleNodes()).filter((n) => n.owner === u.uid); });
on('POST', '/my/nodes/claim', async ({ body }) => {
  const u = needLogin();
  const id = String(body.node_id || '').trim().toUpperCase();
  const code = String(body.claim_code || '').trim().toUpperCase();
  try {
    await update(ref(db), { [`nodes/${id}/claim_proof`]: code, [`nodes/${id}/owner`]: u.uid });
  } catch { fail('ID node atau kode klaim salah, atau node sudah diklaim.'); }
  if (u.role === 'public') await update(ref(db, `users/${u.uid}`), { role: 'owner' });
  const device = await createDeviceAccount('node', id);
  await set(ref(db, `nodes/${id}/device`), device.uid);
  await reloadProfile();
  return { ok: true, node_id: id, api_key: `${device.email} / ${device.password}` };
});
on('PATCH', '/my/nodes/:id', async ({ params, body }) => {
  needLogin();
  const n = await val(`nodes/${params.id}`).catch(() => null);
  if (!n || (n.owner !== profile.uid && !isAdmin)) fail('Node tidak ditemukan.', 404);
  const h3 = await H3();
  const lat = body.lat !== undefined ? Number(body.lat) : n.lat, lng = body.lng !== undefined ? Number(body.lng) : n.lng;
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) fail('Koordinat tidak valid.');
  const isPublic = body.is_public === undefined ? Boolean(n.is_public) : Boolean(body.is_public);
  const cell = h3.latLngToCell(lat, lng, 9), sector = h3.cellToParent(cell, 7);
  const name = body.name ? String(body.name).slice(0, 80) : n.name;
  const latest = await val(`latest/${params.id}`);
  const upd = {
    [`nodes/${params.id}/name`]: name, [`nodes/${params.id}/lat`]: lat, [`nodes/${params.id}/lng`]: lng,
    [`nodes/${params.id}/cell`]: cell, [`nodes/${params.id}/sector`]: sector, [`nodes/${params.id}/is_public`]: isPublic,
    [`status/${params.id}/sector`]: sector,
    [`pub/${params.id}`]: isPublic ? { name, lat, lng, cell, sector, demo: n.demo || null, last: latest || null } : null,
  };
  await update(ref(db), upd);
  return { ok: true };
});
on('POST', '/my/nodes/:id/rotate-key', async ({ params }) => {
  needLogin();
  const device = await createDeviceAccount('node', params.id);
  await set(ref(db, `nodes/${params.id}/device`), device.uid);
  return { api_key: `${device.email} / ${device.password}` };
});
on('GET', '/my/gateways', async () => {
  const u = needLogin();
  const [gws, sectors] = await Promise.all([val('gateways'), sectorSummary()]);
  return entries(gws).filter(([, g]) => isAdmin || g.owner === u.uid).map(([id, g]) => {
    const watch = new Set(Object.keys(g.sectors || {}));
    const affected = sectors.filter((s) => watch.has(s.cell) && s.level > 0);
    const level = affected.reduce((m, s) => Math.max(m, s.level), 0);
    return { id, ...g, warning: { level, status: RISK_LEVELS[level].name, action: RISK_LEVELS[level].action, sectors_watched: watch.size, sectors_affected: affected } };
  });
});
on('POST', '/my/gateways', async ({ body }) => {
  const u = needLogin();
  if (!['mitra', 'instansi'].includes(u.plan) && !isAdmin) fail('Perangkat peringatan pemukiman tersedia untuk Mitra Node dan Instansi.', 402);
  const lat = Number(body.lat), lng = Number(body.lng);
  if (!body.name || !Number.isFinite(lat) || !Number.isFinite(lng)) fail('Nama dan koordinat wajib diisi.');
  const h3 = await H3();
  const k = Math.min(5, Math.max(1, Number(body.radius_k) || 2));
  const id = 'GW-' + randId(3);
  const sectors = Object.fromEntries(h3.gridDisk(h3.latLngToCell(lat, lng, 7), k).map((c) => [c, true]));
  await set(ref(db, `gateways/${id}`), { name: String(body.name).slice(0, 80), lat, lng, radius_k: k, owner: u.uid, sectors, created_at: nowIso() });
  return { id, api_key: `Baca publik: ${FIREBASE.databaseURL}/gateways/${id}/sectors.json dan /status.json` };
});
on('GET', '/my/points', async () => {
  const u = needLogin();
  await reloadProfile();
  const log = entries(await val(`points_log/${u.uid}`)).map(([, l]) => l).sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 50);
  return { points: profile.points || 0, ledger: log };
});
on('POST', '/my/points/redeem', async ({ body }) => {
  const u = needLogin();
  const item = POINTS.redeem.find((r) => r.key === body.key);
  if (!item) fail('Hadiah tidak ditemukan.');
  if ((u.points || 0) < item.cost) fail(`Poin belum cukup (butuh ${item.cost}).`);
  await push(ref(db, 'redeems'), { uid: u.uid, email: u.email, key: item.key, label: item.label, cost: item.cost, status: 'pending', ts: nowIso() });
  return { ok: true, message: `Permintaan tukar "${item.label}" terkirim. Admin akan memprosesnya.` };
});

// --- pembayaran (sandbox: dikonfirmasi admin)
on('POST', '/checkout', async ({ body }) => {
  let amount, plan = null;
  if (body.kind === 'subscription') {
    needLogin();
    if (!PLANS[body.plan] || body.plan === 'free') fail('Paket tidak valid.');
    plan = body.plan; amount = PLANS[plan].price;
  } else if (body.kind === 'node') {
    needLogin();
    const offer = OFFERS.find((o) => o.id === body.offer);
    if (!offer) fail('Penawaran tidak valid.');
    plan = offer.id; amount = offer.price;
  } else if (body.kind === 'donation') {
    amount = Math.round(Number(body.amount));
    if (!(amount >= 5000)) fail('Donasi minimal Rp5.000.');
  } else fail('Jenis transaksi tidak valid.');
  const p = { kind: body.kind, plan, amount, status: 'pending', ts: nowIso(),
    donor_name: body.donor_name ? String(body.donor_name).slice(0, 60) : null, message: body.message ? String(body.message).slice(0, 200) : null };
  if (profile) Object.assign(p, { uid: profile.uid, email: profile.email });
  const r = await push(ref(db, 'payments'), p);
  return { id: r.key, amount, sandbox: true, pending_admin: true };
});

// --- ATLAS (mode ringkasan otomatis; AI butuh server untuk menyimpan kunci API)
on('POST', '/atlas', async ({ body }) => {
  const u = needLogin();
  if (!planOf(u).atlasPerDay) fail('ATLAS tersedia mulai paket Warga+. Tukarkan 300 poin untuk mencoba sebulan gratis.', 402);
  const nodes = await visibleNodes();
  const sectors = await sectorSummary();
  const q = String(body.question || '').toUpperCase();
  const ids = q.match(/AGN-[0-9A-Z]+/g) || [];
  const lines = [];
  for (const id of ids) {
    const n = nodes.find((x) => x.id === id);
    if (!n) { lines.push(`${id}: node tidak ditemukan atau privat.`); continue; }
    const rows = await history([id], isoDaysAgo(1), nowIso(), 'hour');
    const first = rows[0], last = rows.at(-1);
    lines.push(`${n.name} (${id}) berstatus ${RISK_LEVELS[n.risk_level ?? 0].name} (skor ${n.risk_score}). ${n.explanation}.`);
    if (first && last) lines.push(`Tren 24 jam: suhu −60 cm ${first.t_60} → ${last.t_60} °C, CO ${first.co_ppm} → ${last.co_ppm} ppm.`);
    lines.push(RISK_LEVELS[n.risk_level ?? 0].action);
  }
  if (!ids.length) {
    const byLv = [0, 1, 2, 3].map((l) => `${RISK_LEVELS[l].name} ${sectors.filter((s) => s.level === l).length}`).join(', ');
    lines.push(`Saat ini ${sectors.length} sektor terpantau: ${byLv}.`);
    const hot = nodes.filter((n) => (n.risk_level ?? 0) >= 1).sort((a, b) => b.risk_score - a.risk_score).slice(0, 3);
    for (const n of hot) lines.push(`• ${n.name} (${n.id}): ${RISK_LEVELS[n.risk_level].name}, ${n.explanation}.`);
    const top = hot[0]?.risk_level ?? 0;
    lines.push(top >= 2 ? `Langkah: ${RISK_LEVELS[top].action} Hubungi BPBD/Manggala Agni setempat.` : 'Tidak ada sektor Siaga/Awas. Tetap pantau sektor favorit Anda.');
    const watched = Object.keys(u.watch_cells || {});
    if (watched.length) lines.push(`Sektor yang Anda pantau: ${watched.map((c) => `${c.slice(0, 7)}… ${RISK_LEVELS[sectors.find((s) => s.cell === c)?.level ?? 0].name}`).join(', ')}.`);
  }
  return { text: lines.join('\n') + '\n\n(ATLAS mode ringkasan otomatis.)', remaining: null };
});

// --- admin
on('GET', '/admin/overview', async () => {
  needAdmin();
  const [users, nodes, status, meta, alerts, reports, payments] = await Promise.all(['users', 'nodes', 'status', 'meta', 'alerts', 'reports', 'payments'].map(val));
  const sectors = await sectorSummary();
  const U = entries(users).map(([, u]) => u), N = entries(status);
  const count = (arr, k) => Object.entries(arr.reduce((m, x) => ({ ...m, [x[k]]: (m[x[k]] || 0) + 1 }), {})).map(([key, c]) => ({ [k]: key, c }));
  const paid = entries(payments).map(([, p]) => p).filter((p) => p.status === 'paid');
  const online = N.filter(([, s]) => Date.now() - new Date(shift(s.ts, s.demo)).getTime() < STALE_MS).length;
  return {
    users: U.length, users_by_role: count(U, 'role'), users_by_plan: count(U, 'plan'),
    nodes: Object.keys(nodes || {}).length, nodes_online: online, nodes_public: Object.keys((await val('pub')) || {}).length,
    sectors: sectors.length, sectors_by_level: [0, 1, 2, 3].map((l) => sectors.filter((s) => s.level === l).length),
    readings: meta?.readings_count || 0, first_reading: shift(meta?.first_reading, true), db_mb: '–',
    open_alerts: N.filter(([, s]) => s.level >= 2).length, pending_reports: entries(reports).filter(([, r]) => r.status === 'pending').length,
    revenue: count(paid, 'kind').map((r) => ({ kind: r.kind, c: r.c, s: paid.filter((p) => p.kind === r.kind).reduce((a, p) => a + p.amount, 0) })),
    readings_per_day: entries(meta?.per_day).map(([d, v]) => ({ d: shift(d + 'T12:00:00Z', true).slice(0, 10), c: v.c, max_level: v.max_level })),
    alerts_total: Object.keys(alerts || {}).length,
  };
});
on('GET', '/admin/users', async () => {
  needAdmin();
  const nodes = entries(await val('nodes'));
  return entries(await val('users')).map(([id, u]) => ({ id, ...u, nodes: nodes.filter(([, n]) => n.owner === id).length })).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
});
on('PATCH', '/admin/users/:id', async ({ params, body }) => {
  needAdmin();
  const upd = {};
  if (['public', 'owner', 'superadmin'].includes(body.role)) upd.role = body.role;
  if (PLANS[body.plan]) upd.plan = body.plan;
  if (body.plan_until !== undefined) upd.plan_until = body.plan_until || null;
  await update(ref(db, `users/${params.id}`), upd);
  return { ok: true };
});
on('GET', '/admin/nodes', async () => {
  needAdmin();
  const [nodes, users, meta] = await Promise.all([visibleNodes(), val('users'), val('meta')]);
  return nodes.map((n) => ({ ...n, owner_email: users?.[n.owner]?.email || null, readings: meta?.per_node?.[n.id] ?? '–' }));
});
on('POST', '/admin/nodes', async ({ body }) => {
  needAdmin();
  const lat = Number(body.lat), lng = Number(body.lng);
  if (!body.name || !Number.isFinite(lat) || !Number.isFinite(lng)) fail('Nama dan koordinat wajib diisi.');
  const id = (body.id || 'AGN-' + randId(2)).toUpperCase();
  if (await val(`nodes/${id}`)) fail('ID node sudah dipakai.');
  const h3 = await H3();
  const cell = h3.latLngToCell(lat, lng, 9), sector = h3.cellToParent(cell, 7);
  const claim = randId(3);
  const device = await createDeviceAccount('node', id);
  await update(ref(db), {
    [`nodes/${id}`]: { name: String(body.name).slice(0, 80), lat, lng, cell, sector, is_public: true, device: device.uid, created_at: nowIso() },
    [`claims/${id}`]: claim,
    [`pub/${id}`]: { name: String(body.name).slice(0, 80), lat, lng, cell, sector },
  });
  return { id, api_key: `${device.email} / ${device.password}`, claim_code: claim, h3_cell: cell, h3_sector: sector };
});
on('DELETE', '/admin/nodes/:id', async ({ params }) => {
  needAdmin();
  const id = params.id;
  await update(ref(db), { [`nodes/${id}`]: null, [`pub/${id}`]: null, [`status/${id}`]: null, [`latest/${id}`]: null, [`readings/${id}`]: null, [`claims/${id}`]: null });
  return { ok: true };
});
const histParams = (q) => {
  const ids = String(q.nodes || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 50);
  const from = q.from ? new Date(q.from).toISOString() : isoDaysAgo(7);
  const to = q.to ? new Date(new Date(q.to).getTime() + (q.to.length <= 10 ? 864e5 - 1 : 0)).toISOString() : nowIso();
  return { ids, from, to, bucket: ['raw', 'hour', 'day'].includes(q.bucket) ? q.bucket : 'hour' };
};
on('GET', '/admin/history', async ({ q }) => {
  needAdmin();
  const p = histParams(q);
  if (!p.ids.length) fail('Pilih minimal satu node.');
  return { ...p, rows: await history(p.ids, p.from, p.to, p.bucket) };
});
on('GET', '/admin/export.csv', async ({ q }) => {
  needAdmin();
  const p = histParams(q);
  const ids = p.ids.length ? p.ids : Object.keys((await val('nodes')) || {});
  return { csv: toCsv(await history(ids, p.from, p.to, p.bucket)), filename: `agnitra_${p.from.slice(0, 10)}_${p.to.slice(0, 10)}_${p.bucket}.csv` };
});
on('GET', '/admin/alerts', async ({ q }) => {
  needAdmin();
  const p = histParams({ ...q, nodes: 'x' });
  const nodes = (await val('nodes')) || {};
  const lvl = Number(q.min_level) || 0;
  return entries(await val('alerts')).map(([id, a]) => ({ id, ...a, ts: shift(a.ts, a.demo), resolved_at: shift(a.resolved_at, a.demo), node_name: nodes[a.node_id]?.name }))
    .filter((a) => a.ts >= p.from && a.ts <= p.to && a.level >= lvl).sort((a, b) => b.ts.localeCompare(a.ts));
});
on('GET', '/admin/reports', async () => {
  needAdmin();
  return entries(await val('reports')).map(([id, r]) => ({ id, ...r })).sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1) || b.ts.localeCompare(a.ts));
});
on('PATCH', '/admin/reports/:id', async ({ params, body }) => {
  needAdmin();
  const r = await val(`reports/${params.id}`);
  if (!r) fail('Laporan tidak ditemukan.', 404);
  if (!['verified', 'rejected'].includes(body.status)) fail('Status tidak valid.');
  await update(ref(db, `reports/${params.id}`), { status: body.status });
  if (body.status === 'verified' && r.status !== 'verified' && r.uid) await addPoints(r.uid, 25, 'Laporan terverifikasi');
  return { ok: true };
});
on('GET', '/admin/payments', async () => {
  needAdmin();
  return entries(await val('payments')).map(([id, p]) => ({ id, ...p })).sort((a, b) => b.ts.localeCompare(a.ts));
});
// Konfirmasi pembayaran sandbox oleh admin: aktifkan paket/node/poin.
on('POST', '/admin/payments/:id/confirm', async ({ params }) => {
  needAdmin();
  const p = await val(`payments/${params.id}`);
  if (!p || p.status !== 'pending') fail('Transaksi tidak ditemukan.', 404);
  await update(ref(db, `payments/${params.id}`), { status: 'paid', paid_at: nowIso() });
  let result = {};
  if (p.kind === 'subscription') await extendPlan(p.uid, p.plan, 30);
  if (p.kind === 'node') {
    const id = 'AGN-' + randId(2);
    await set(ref(db, `nodes/${id}`), { name: 'Node baru (belum dipasang)', lat: 0, lng: 0, cell: '', sector: '', is_public: true, owner: p.uid, created_at: nowIso() });
    const u = await val(`users/${p.uid}`);
    if (u?.role === 'public') await update(ref(db, `users/${p.uid}`), { role: 'owner' });
    await extendPlan(p.uid, 'mitra', p.plan === 'buy_node' ? 90 : 365);
    result = { node_id: id };
  }
  if (p.kind === 'donation') {
    await push(ref(db, 'donations_public'), { name: p.donor_name || 'Anonim', amount: p.amount, message: p.message || null, ts: nowIso() });
    await update(ref(db, 'meta'), { donations_total: increment(p.amount) });
    if (p.uid) await addPoints(p.uid, Math.floor(p.amount / 1000), `Donasi Rp${p.amount.toLocaleString('id-ID')}`);
  }
  return { ok: true, ...result };
});
on('GET', '/admin/redeems', async () => { needAdmin(); return entries(await val('redeems')).map(([id, r]) => ({ id, ...r })).sort((a, b) => b.ts.localeCompare(a.ts)); });
on('POST', '/admin/redeems/:id/:action', async ({ params }) => {
  needAdmin();
  const r = await val(`redeems/${params.id}`);
  if (!r || r.status !== 'pending') fail('Permintaan tidak ditemukan.', 404);
  if (params.action === 'approve') {
    const u = await val(`users/${r.uid}`);
    if ((u.points || 0) < r.cost) fail('Poin pengguna tidak cukup.');
    await addPoints(r.uid, -r.cost, `Tukar: ${r.label}`);
    if (r.key === 'warga_plus_month') await extendPlan(r.uid, 'warga_plus', 30);
  }
  await update(ref(db, `redeems/${params.id}`), { status: params.action === 'approve' ? 'approved' : 'rejected' });
  return { ok: true };
});
// Poin harian node publik (tanpa server, dijalankan admin dari panel).
on('POST', '/admin/accrue-points', async () => {
  needAdmin();
  const today = new Date().toISOString().slice(0, 10);
  const [nodes, pub, status, users, done] = await Promise.all([val('nodes'), val('pub'), val('status'), val('users'), val(`meta/accrued/${today}`)]);
  let n = 0;
  for (const [id, node] of entries(nodes)) {
    if (!node.owner || !pub?.[id] || done?.[id]) continue;
    const st = status?.[id];
    if (!st || Date.now() - new Date(shift(st.ts, st.demo)).getTime() > 864e5) continue;
    const plan = users?.[node.owner]?.plan;
    await addPoints(node.owner, plan === 'mitra' || plan === 'instansi' ? 20 : 10, `Node publik online ${id} (${today})`);
    await set(ref(db, `meta/accrued/${today}/${id}`), true);
    n++;
  }
  return { credited: n };
});
on('GET', '/admin/ads', async () => { needAdmin(); return entries(await val('ads')).map(([id, a]) => ({ id, ...a })); });
on('POST', '/admin/ads', async ({ body }) => {
  needAdmin();
  if (!body.title || !body.body || !body.url) fail('Judul, isi, dan URL wajib diisi.');
  const r = await push(ref(db, 'ads'), { title: body.title, body: body.body, cta: body.cta || 'Lihat', url: body.url, active: true });
  return { id: r.key };
});
on('PATCH', '/admin/ads/:id', async ({ params, body }) => { needAdmin(); await update(ref(db, `ads/${params.id}`), { active: Boolean(body.active) }); return { ok: true }; });
on('DELETE', '/admin/ads/:id', async ({ params }) => { needAdmin(); await remove(ref(db, `ads/${params.id}`)); return { ok: true }; });

export { scoreReading };
