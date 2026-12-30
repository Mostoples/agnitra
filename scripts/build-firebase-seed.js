// Membuat data demo untuk Firebase Realtime Database: 30 node, 14 hari riwayat, 1 kejadian bara (AGN-0003).
// Jalankan: node scripts/build-firebase-seed.js  lalu  firebase database:set / data/firebase-seed.json
// Data diberi tanda demo:true; browser menggesernya ke "sekarang" memakai config/demo_seeded_at.
import fs from 'node:fs';
import { latLngToCell, cellToParent } from 'h3-js';
import { scoreReading, explain } from '../server/risk.js';
import { RISK_LEVELS } from '../server/plans.js';

let a = 42;
const rand = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const noise = (s) => (rand() + rand() + rand() - 1.5) * 2 * s;
const code = () => Math.floor(rand() * 0xffffff).toString(16).toUpperCase().padStart(6, '0');

const now = Date.now();
const DAYS = 14, STEP = 30 * 60_000;
const firstTs = now - DAYS * 864e5;
const fireStart = now - 40 * 3600_000;
const clusters = [
  { area: 'Pulang Pisau', lat: -2.735, lng: 114.2, n: 12, priv: true },
  { area: 'Ogan Komering Ilir', lat: -3.36, lng: 105.62, n: 10 },
  { area: 'Pelalawan', lat: 0.25, lng: 102.1, n: 8 },
];

const out = { config: { demo_seeded_at: new Date(now).toISOString() }, meta: { per_day: {}, per_node: {}, readings_count: 0, donations_total: 0 },
  nodes: {}, claims: {}, pub: {}, status: {}, latest: {}, readings: {}, alerts: {}, ads: {}, donations_public: {}, gateways: {}, reports: {} };

const nodes = [];
let seq = 1;
for (const c of clusters) {
  for (let i = 0; i < c.n; i++) {
    const lat = +(c.lat + (rand() - 0.5) * 0.12).toFixed(6), lng = +(c.lng + (rand() - 0.5) * 0.12).toFixed(6);
    const id = `AGN-${String(seq++).padStart(4, '0')}`;
    const cell = latLngToCell(lat, lng, 9), sector = cellToParent(cell, 7);
    const isPublic = !(c.priv && i % 4 === 3);
    const name = `${c.area} #${i + 1}`;
    out.nodes[id] = { name, lat, lng, cell, sector, is_public: isPublic, demo: true, created_at: new Date(firstTs).toISOString() };
    out.claims[id] = code();
    nodes.push({ id, name, lat, lng, sector, isPublic, i, c, dryness: rand() });
  }
}
const fire = nodes.find((n) => n.c.area === 'Pulang Pisau' && n.i === 2);

let alertSeq = 1;
for (const n of nodes) {
  const dist = Math.hypot(n.lat - fire.lat, n.lng - fire.lng) * 111;
  const rows = {};
  let open = 0, last = null;
  for (let t = firstTs; t <= now; t += STEP) {
    const dayFrac = ((t / 3600_000 + 7) % 24) / 24;
    const prog = (t - firstTs) / (now - firstTs);
    const diurnal = Math.sin((dayFrac - 0.25) * 2 * Math.PI);
    const r = {
      t_surface: 29 + 5 * diurnal + noise(0.6), t_30: 27.5 + 1.2 * diurnal + noise(0.2), t_60: 26.8 + noise(0.15), t_100: 26.2 + noise(0.1),
      soil_moisture: 62 - 26 * prog * (0.6 + n.dryness * 0.7) + noise(1), water_table: 35 + 45 * prog * (0.5 + n.dryness) + noise(2),
      co_ppm: Math.max(0.3, 2 + noise(0.8)), ch4_ppm: 1.95 + Math.abs(noise(0.15)), battery: 100 - prog * 18 + noise(0.3),
    };
    if (t > fireStart) {
      const h = (t - fireStart) / 3600_000, reach = Math.exp(-dist / 2.2);
      r.t_100 += reach * Math.min(70, h * 1.9);
      r.t_60 += reach * Math.min(48, Math.max(0, h - 6) * 1.5);
      r.t_30 += reach * Math.min(22, Math.max(0, h - 14) * 0.9);
      r.co_ppm += reach * Math.min(190, Math.max(0, h - 10) * 6.5);
      r.ch4_ppm += reach * Math.min(14, Math.max(0, h - 10) * 0.45);
      r.soil_moisture -= reach * Math.min(10, h * 0.3);
    }
    for (const k of Object.keys(r)) r[k] = Math.round(r[k] * 100) / 100;
    Object.assign(r, scoreReading(r));
    rows[String(t).padStart(13, '0')] = r;
    const day = new Date(t).toISOString().slice(0, 10);
    const pd = (out.meta.per_day[day] ??= { c: 0, max_level: 0 });
    pd.c++; pd.max_level = Math.max(pd.max_level, r.risk_level);
    const ts = new Date(t).toISOString();
    if (r.risk_level >= 2 && r.risk_level > open) {
      const lv = RISK_LEVELS[r.risk_level];
      out.alerts[`a${String(alertSeq++).padStart(5, '0')}`] = {
        node_id: n.id, sector: n.sector, level: r.risk_level, ts, demo: true,
        message: n.isPublic ? `${lv.name}: ${n.name} — ${explain(r)}. ${lv.action}` : `${lv.name}: terdeteksi oleh node privat di sektor ini.`,
      };
      open = r.risk_level;
    }
    last = { ...r, ts };
  }
  out.readings[n.id] = rows;
  out.meta.per_node[n.id] = Object.keys(rows).length;
  out.meta.readings_count += Object.keys(rows).length;
  out.latest[n.id] = last;
  out.status[n.id] = { level: last.risk_level, score: last.risk_score, ts: last.ts, sector: n.sector, demo: true };
  if (n.isPublic) out.pub[n.id] = { name: n.name, lat: n.lat, lng: n.lng, cell: out.nodes[n.id].cell, sector: n.sector, demo: true, last };
}
out.meta.first_reading = new Date(firstTs).toISOString();

const ads = [
  ['Pompa Air Portabel untuk Regu MPA', 'Diskon 15% untuk kelompok Masyarakat Peduli Api. Siap pakai untuk pembasahan gambut.', 'Lihat penawaran', 'https://example.com/pompa'],
  ['Pelatihan Pemadaman Kebakaran Gambut', 'Kelas akhir pekan bersama instruktur berpengalaman. Kuota terbatas.', 'Daftar', 'https://example.com/pelatihan'],
  ['Bebas iklan dengan Warga+', 'Rp29.000/bulan: tanpa pop-up, ATLAS, dan unduh data historis.', 'Langganan', '/pricing'],
];
ads.forEach(([title, body, cta, url], i) => { out.ads[`ad${i + 1}`] = { title, body, cta, url, active: true }; });
[['Rina', 50000, 'Semoga gambut kita tetap basah'], ['Anonim', 250000, null], ['Komunitas Hijau Palangka', 1000000, 'Untuk node di sekolah-sekolah'], ['Andi', 25000, 'Semangat tim Agnitra!']]
  .forEach(([name, amount, message], i) => { out.donations_public[`d${i + 1}`] = { name, amount, message, ts: new Date(now - (i + 1) * 864e5).toISOString() }; out.meta.donations_total += amount; });

const gLat = fire.lat + 0.03, gLng = fire.lng + 0.02;
const { gridDisk } = await import('h3-js');
out.gateways['GW-DESA01'] = { name: 'Sirene Desa Garantung', lat: gLat, lng: gLng, radius_k: 2, owner: null,
  sectors: Object.fromEntries(gridDisk(latLngToCell(gLat, gLng, 7), 2).map((c) => [c, true])), created_at: new Date(now).toISOString() };
out.reports.r1 = { uid: 'demo', email: 'warga@contoh.id', lat: fire.lat + 0.004, lng: fire.lng - 0.003, sector: fire.sector, kind: 'bau_gambut',
  note: 'Tercium bau gambut terbakar dekat kanal, asap tipis.', status: 'pending', ts: new Date(now - 6 * 3600_000).toISOString() };

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/firebase-seed.json', JSON.stringify(out));
console.log(`${nodes.length} node, ${out.meta.readings_count} bacaan, ${Object.keys(out.alerts).length} peringatan → data/firebase-seed.json (${(fs.statSync('data/firebase-seed.json').size / 1e6).toFixed(1)} MB)`);
