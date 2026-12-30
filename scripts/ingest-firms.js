// Agnitra — ambil hotspot satelit NASA FIRMS (file CSV publik, tanpa kunci API) dan simpan ke Realtime Database /sat/firms.
// Dijalankan berkala (mis. tiap 30 menit). Situs membaca /sat/firms (publik, hanya-baca) untuk layer "Hotspot satelit".
//
// Pakai:
//   node scripts/ingest-firms.js --dry [--out file.json]   uji: ambil & olah data, tidak menulis ke database
//   node scripts/ingest-firms.js                           tulis ke Firebase (butuh kunci service account, lihat bawah)
//   FIREBASE_DATABASE_EMULATOR_HOST=127.0.0.1:9000 node scripts/ingest-firms.js   tulis ke emulator lokal (tanpa kunci)
//
// Kunci service account Firebase (JSON) dicari di: env FIREBASE_SERVICE_ACCOUNT (path), lalu secrets/firebase-service-account.json.
// Cara membuat: Firebase Console > Project settings > Service accounts > Generate new private key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { latLngToCell, cellToParent } from 'h3-js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
const DB_URL = 'https://agnitra-id-default-rtdb.firebaseio.com';
const SECTOR_RES = 7;                                   // sama dengan sektor node (server/services.js)
const BBOX = { s: -11.5, n: 6.5, w: 94.5, e: 141.5 };   // saring kasar dulu, lalu dengan grid daratan Indonesia
// Grid heksagon res-5 daratan Indonesia (sama dengan peta situs): menyaring titik di luar Indonesia & menandai lahan gambut.
const GRID = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'data', 'indonesia-h3-r5.json'), 'utf8'));
const LAND = new Map(GRID.cells.map(([c, , , peat]) => [c, Boolean(peat)]));
const MAX_POINTS = 5000;

// File publik FIRMS wilayah Asia Tenggara, 24 jam terakhir; diperbarui NASA kira-kira tiap jam.
const BASE = 'https://firms.modaps.eosdis.nasa.gov/data/active_fire';
const SOURCES = [
  { id: 'VIIRS_N20', url: `${BASE}/noaa-20-viirs-c2/csv/J1_VIIRS_C2_SouthEast_Asia_24h.csv`, res_m: 375 },
  { id: 'VIIRS_N21', url: `${BASE}/noaa-21-viirs-c2/csv/J2_VIIRS_C2_SouthEast_Asia_24h.csv`, res_m: 375 },
  { id: 'VIIRS_SNPP', url: `${BASE}/suomi-npp-viirs-c2/csv/SUOMI_VIIRS_C2_SouthEast_Asia_24h.csv`, res_m: 375 },
  { id: 'MODIS', url: `${BASE}/modis-c6.1/csv/MODIS_C6_1_SouthEast_Asia_24h.csv`, res_m: 1000 },
];

function parseCsv(text) {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const cols = head.split(',');
  return lines.filter(Boolean).map((l) => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v])));
}
// Keyakinan disamakan: VIIRS memakai low/nominal/high, MODIS memakai 0-100.
function confidence(c) {
  if (c === 'h' || c === 'high') return 'high';
  if (c === 'l' || c === 'low') return 'low';
  if (c === 'n' || c === 'nominal') return 'nominal';
  const v = Number(c);
  return Number.isFinite(v) ? (v >= 80 ? 'high' : v >= 30 ? 'nominal' : 'low') : 'nominal';
}
const isoTime = (d, t) => `${d}T${t.padStart(4, '0').slice(0, 2)}:${t.padStart(4, '0').slice(2)}:00Z`;

async function fetchSource(src) {
  const res = await fetch(src.url, { headers: { 'User-Agent': 'agnitra-firms-ingest' } });
  if (!res.ok) throw new Error(`${src.id}: HTTP ${res.status}`);
  const rows = parseCsv(await res.text());
  return { src, last_modified: res.headers.get('last-modified'), rows };
}

async function main() {
  const results = await Promise.allSettled(SOURCES.map(fetchSource));
  const sources = {}; const points = [];
  for (const [i, r] of results.entries()) {
    const id = SOURCES[i].id;
    if (r.status === 'rejected') { sources[id] = { ok: false, error: String(r.reason.message || r.reason) }; continue; }
    let n = 0;
    for (const row of r.value.rows) {
      const lat = Number(row.latitude), lng = Number(row.longitude);
      if (!(lat >= BBOX.s && lat <= BBOX.n && lng >= BBOX.w && lng <= BBOX.e)) continue;
      const sector = latLngToCell(lat, lng, SECTOR_RES), r5 = cellToParent(sector, GRID.res);
      if (!LAND.has(r5)) continue;   // di luar daratan Indonesia (negara tetangga, laut, anjungan lepas pantai)
      points.push({
        lat: Math.round(lat * 1e4) / 1e4, lng: Math.round(lng * 1e4) / 1e4,
        t: isoTime(row.acq_date, row.acq_time), src: id, res_m: r.value.src.res_m,
        frp: Number(row.frp) || 0, conf: confidence(row.confidence), dn: row.daynight,
        peat: LAND.get(r5), sector,
      });
      n++;
    }
    sources[id] = { ok: true, count: n, last_modified: r.value.last_modified };
  }
  if (!Object.values(sources).some((s) => s.ok)) throw new Error('Semua sumber FIRMS gagal diambil: ' + JSON.stringify(sources));

  // titik terbaru & terkuat diutamakan bila melebihi batas
  points.sort((a, b) => (b.t.localeCompare(a.t)) || (b.frp - a.frp));
  const kept = points.slice(0, MAX_POINTS);
  const sectors = {};
  for (const p of kept) {
    const s = (sectors[p.sector] ??= { n: 0, frp_max: 0, high: 0, last: p.t, peat: p.peat });
    s.n++; s.frp_max = Math.max(s.frp_max, p.frp); if (p.conf === 'high') s.high++;
    if (p.t > s.last) s.last = p.t;
  }
  const doc = {
    updated: new Date().toISOString(),
    window_h: 24,
    source: 'NASA FIRMS (VIIRS 375 m, MODIS 1 km) — https://firms.modaps.eosdis.nasa.gov',
    sources, count: kept.length, truncated: points.length > kept.length,
    latest: kept[0]?.t ?? null,
    peat_count: kept.filter((p) => p.peat).length,
    points: kept.map(({ sector, ...p }) => ({ ...p, sector })),
    sectors,
  };

  const summary = `${doc.count} hotspot di Indonesia (${doc.peat_count} di lahan gambut), ${Object.keys(sectors).length} sektor; sumber: ` +
    Object.entries(sources).map(([k, v]) => `${k}=${v.ok ? v.count : 'GAGAL'}`).join(' ') + `; terbaru ${doc.latest}`;
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(doc));
  if (DRY) { console.log('[dry]', summary); return; }

  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getDatabase } = await import('firebase-admin/database');
  const emulator = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  let credential;
  if (!emulator) {
    const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT || path.join(ROOT, 'secrets', 'firebase-service-account.json');
    if (!fs.existsSync(keyPath)) throw new Error(`Kunci service account tidak ditemukan di ${keyPath}. Lihat komentar di atas skrip ini.`);
    credential = cert(JSON.parse(fs.readFileSync(keyPath, 'utf8')));
  }
  const app = initializeApp({ ...(credential ? { credential } : { projectId: 'agnitra-id' }), databaseURL: emulator ? `http://${emulator}?ns=agnitra-id-default-rtdb` : DB_URL });
  await getDatabase(app).ref('sat/firms').set(doc);
  console.log(`[${emulator ? 'emulator' : 'firebase'}]`, summary);
  process.exit(0);
}

main().catch((e) => { console.error('GAGAL:', e.message); process.exit(1); });
