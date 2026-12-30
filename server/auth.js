import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { db } from './db.js';
import { planOf } from './plans.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-ganti-di-produksi';
// Firebase Hosting hanya meneruskan cookie bernama __session ke backend.
const COOKIE = '__session';

export function issueSession(res, user) {
  const token = jwt.sign({ uid: user.id }, SECRET, { expiresIn: '30d' });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 3600 * 1000,
  });
}

export function clearSession(res) {
  res.clearCookie(COOKIE);
}

// Menempelkan req.user (atau null) di setiap request.
export function loadUser(req, _res, next) {
  req.user = null;
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const { uid } = jwt.verify(token, SECRET);
      req.user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) || null;
    } catch { /* token kedaluwarsa/tidak valid: anggap tamu */ }
  }
  req.plan = planOf(req.user);
  next();
}

export const requireLogin = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Akses ditolak.' });
  next();
};

export function publicUser(u) {
  if (!u) return null;
  const plan = planOf(u);
  return {
    id: u.id, email: u.email, name: u.name, avatar: u.avatar, role: u.role,
    plan: u.plan, plan_name: plan.name, plan_until: u.plan_until, points: u.points,
    watch_cells: JSON.parse(u.watch_cells || '[]'),
    perks: { ads: plan.ads, atlasPerDay: plan.atlasPerDay, historyDays: plan.historyDays, watchCells: plan.watchCells, export: plan.export },
  };
}

// Verifikasi ID token Firebase Authentication (login Google via Firebase).
// Sertifikat publik Google di-cache sesuai header Cache-Control.
let certCache = { certs: null, until: 0 };
async function firebaseCerts() {
  if (certCache.certs && Date.now() < certCache.until) return certCache.certs;
  const r = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  const maxAge = Number(/max-age=(\d+)/.exec(r.headers.get('cache-control') || '')?.[1] || 3600);
  certCache = { certs: await r.json(), until: Date.now() + maxAge * 1000 };
  return certCache.certs;
}

export async function verifyFirebaseIdToken(idToken) {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const decoded = jwt.decode(idToken, { complete: true });
  const cert = decoded && (await firebaseCerts())[decoded.header.kid];
  if (!cert) throw new Error('Token Firebase tidak valid.');
  const p = jwt.verify(idToken, cert, { algorithms: ['RS256'], audience: projectId, issuer: `https://securetoken.google.com/${projectId}` });
  if (!p.email || !p.email_verified) throw new Error('Email akun Google belum terverifikasi.');
  return { sub: p.user_id || p.sub, email: p.email.toLowerCase(), name: p.name || p.email.split('@')[0], picture: p.picture };
}

// Alternatif tanpa Firebase: ID token Google Identity Services.
export async function verifyGoogleIdToken(idToken) {
  const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!r.ok) throw new Error('Token Google tidak valid.');
  const p = await r.json();
  if (p.aud !== process.env.GOOGLE_CLIENT_ID) throw new Error('Token Google bukan untuk aplikasi ini.');
  if (p.email_verified !== 'true' && p.email_verified !== true) throw new Error('Email Google belum terverifikasi.');
  return { sub: p.sub, email: p.email, name: p.name || p.email.split('@')[0], picture: p.picture };
}

export const newApiKey = (prefix) => `${prefix}_${crypto.randomBytes(24).toString('base64url')}`;
export const hashKey = (key) => crypto.createHash('sha256').update(key).digest('hex');
