// Mengisi database dengan data demo: pengguna, 30 node di 3 lanskap gambut, 14 hari riwayat,
// dan satu kejadian bara bawah tanah yang sedang berkembang. Jalankan: npm run seed
import 'dotenv/config';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { db, addPoints, dataDir } from './db.js';
import { cellsFor } from './services.js';
import { scoreReading } from './risk.js';
import { newApiKey, hashKey } from './auth.js';

let rand = Math.random;

export function seed({ production = process.env.NODE_ENV === 'production' } = {}) {
  const reset = ['atlas_usage', 'ads', 'payments', 'points_ledger', 'reports', 'gateways', 'alerts', 'readings', 'nodes', 'users'];
  for (const t of reset) db.exec(`DELETE FROM ${t}`);
  db.exec("DELETE FROM sqlite_sequence");

  // ---- Pengguna --------------------------------------------------------------
  const mkUser = (email, name, role, plan, password) => db.prepare(
    'INSERT INTO users (email, name, role, plan, plan_until, password_hash) VALUES (?,?,?,?,?,?)',
  ).run(email, name, role, plan, plan === 'free' ? null : new Date(Date.now() + 300 * 864e5).toISOString(), password ? bcrypt.hashSync(password, 10) : null).lastInsertRowid;

  // Di produksi kata sandi admin demo diacak; super admin masuk lewat Google (ADMIN_EMAILS).
  const adminPass = production ? crypto.randomBytes(18).toString('base64url') : 'admin12345';
  const adminId = mkUser('admin@agnitra.id', 'Super Admin Agnitra', 'superadmin', 'instansi', adminPass);
  const mitraId = mkUser('mitra@agnitra.id', 'Kelompok Tani Gambut Lestari', 'owner', 'mitra', 'mitra12345');
  const bpbdId = mkUser('bpbd@agnitra.id', 'BPBD Kab. Pulang Pisau', 'owner', 'instansi', 'bpbd12345');
  const wargaId = mkUser('warga@agnitra.id', 'Siti (Warga+)', 'public', 'warga_plus', 'warga12345');
  const publikId = mkUser('publik@agnitra.id', 'Budi (Publik)', 'public', 'free', 'publik12345');
  for (const id of [mitraId, bpbdId, wargaId, publikId]) addPoints(id, 20, 'Bergabung dengan Agnitra');
  addPoints(mitraId, 340, 'Node publik online (akumulasi demo)');
  addPoints(publikId, 285, 'Laporan & kontribusi (akumulasi demo)');

  // ---- Node --------------------------------------------------------------------
  const clusters = [
    { area: 'Pulang Pisau, Kalteng', lat: -2.735, lng: 114.20, owner: mitraId, n: 12 },
    { area: 'Ogan Komering Ilir, Sumsel', lat: -3.36, lng: 105.62, owner: bpbdId, n: 10 },
    { area: 'Pelalawan, Riau', lat: 0.25, lng: 102.10, owner: null, n: 8 },
  ];
  let seq = 1;
  rand = mulberry32(42);
  const nodes = [];
  for (const c of clusters) {
    for (let i = 0; i < c.n; i++) {
      const lat = c.lat + (rand() - 0.5) * 0.12, lng = c.lng + (rand() - 0.5) * 0.12;
      const id = `AGN-${String(seq++).padStart(4, '0')}`;
      const key = newApiKey('agn');
      const isPublic = !(c.owner === mitraId && i % 4 === 3); // sebagian node mitra privat
      const { h3_cell, h3_sector } = cellsFor(lat, lng);
      db.prepare('INSERT INTO nodes (id, owner_id, name, lat, lng, h3_cell, h3_sector, is_public, api_key_hash, claim_code, firmware) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(id, c.owner, `${c.area.split(',')[0]} #${i + 1}`, lat, lng, h3_cell, h3_sector, isPublic ? 1 : 0, hashKey(key), c.owner ? null : `CLM${String(seq).padStart(3, '0')}`, '1.2.0');
      nodes.push({ id, key, lat, lng, cluster: c, i, dryness: rand() });
    }
  }
  // Simpan kunci untuk simulator (hanya untuk pengembangan; jangan pernah di produksi).
  fs.writeFileSync(path.join(dataDir, 'dev-node-keys.json'), JSON.stringify(nodes.map(({ id, key, lat, lng }) => ({ id, key, lat, lng })), null, 2));

  // ---- Riwayat bacaan ------------------------------------------------------------
  const DAYS = 14, STEP_MIN = 30;
  const now = Date.now();
  const firstTs = now - DAYS * 864e5;
  const fireNode = nodes.find((n) => n.cluster.owner === mitraId && n.i === 2);
  const fireStart = now - 40 * 3600_000;

  const insert = db.prepare(`INSERT INTO readings (node_id, ts, t_surface, t_30, t_60, t_100, soil_moisture, water_table, co_ppm, ch4_ppm, battery, risk_score, risk_level)
    VALUES (@node_id, @ts, @t_surface, @t_30, @t_60, @t_100, @soil_moisture, @water_table, @co_ppm, @ch4_ppm, @battery, @risk_score, @risk_level)`);
  const alertIns = db.prepare('INSERT INTO alerts (node_id, h3_sector, level, message, ts, resolved_at) VALUES (?,?,?,?,?,?)');

  db.transaction(() => {
    for (const n of nodes) {
      const node = db.prepare('SELECT * FROM nodes WHERE id = ?').get(n.id);
      const distToFire = Math.hypot(n.lat - fireNode.lat, n.lng - fireNode.lng) * 111; // km
      let openLevel = 0;
      for (let t = firstTs; t <= now; t += STEP_MIN * 60_000) {
        const dayFrac = ((t / 3600_000 + 7) % 24) / 24; // WIB
        const progress = (t - firstTs) / (now - firstTs); // musim kemarau makin kering
        const diurnal = Math.sin((dayFrac - 0.25) * 2 * Math.PI);
        const r = {
          node_id: n.id,
          ts: new Date(t).toISOString(),
          t_surface: 29 + 5 * diurnal + noise(0.6),
          t_30: 27.5 + 1.2 * diurnal + noise(0.2),
          t_60: 26.8 + noise(0.15),
          t_100: 26.2 + noise(0.1),
          soil_moisture: 62 - 26 * progress * (0.6 + n.dryness * 0.7) + noise(1),
          water_table: 35 + 45 * progress * (0.5 + n.dryness) + noise(2),
          co_ppm: Math.max(0.3, 2 + noise(0.8)),
          ch4_ppm: 1.95 + Math.abs(noise(0.15)),
          battery: 100 - progress * 18 + noise(0.3),
        };
        // Bara gambut menjalar dari bawah: lapisan dalam memanas lebih dulu, lalu CO naik.
        if (t > fireStart) {
          const h = (t - fireStart) / 3600_000;
          const reach = Math.exp(-distToFire / 2.2);
          r.t_100 += reach * Math.min(70, h * 1.9);
          r.t_60 += reach * Math.min(48, Math.max(0, h - 6) * 1.5);
          r.t_30 += reach * Math.min(22, Math.max(0, h - 14) * 0.9);
          r.co_ppm += reach * Math.min(190, Math.max(0, h - 10) * 6.5);
          r.ch4_ppm += reach * Math.min(14, Math.max(0, h - 10) * 0.45);
          r.soil_moisture -= reach * Math.min(10, h * 0.3);
        }
        for (const k of Object.keys(r)) if (typeof r[k] === 'number') r[k] = Math.round(r[k] * 100) / 100;
        Object.assign(r, scoreReading(r));
        insert.run(r);
        if (r.risk_level >= 2 && r.risk_level > openLevel) {
          alertIns.run(n.id, node.h3_sector, r.risk_level, `${['', '', 'Siaga', 'Awas'][r.risk_level]}: ${node.name}, anomali suhu bawah permukaan dan gas pembakaran.`, r.ts, null);
          openLevel = r.risk_level;
        }
      }
      db.prepare('UPDATE nodes SET last_seen = ? WHERE id = ?').run(new Date(now).toISOString(), n.id);
    }
  })();

  // ---- Lain-lain ---------------------------------------------------------------
  const gwKey = newApiKey('gw');
  db.prepare('INSERT INTO gateways (id, name, lat, lng, h3_cell, radius_k, api_key_hash, owner_id) VALUES (?,?,?,?,?,?,?,?)')
    .run('GW-DESA01', 'Sirene Desa Garantung', fireNode.lat + 0.03, fireNode.lng + 0.02, cellsFor(fireNode.lat + 0.03, fireNode.lng + 0.02).h3_cell, 2, hashKey(gwKey), mitraId);
  fs.writeFileSync(path.join(dataDir, 'dev-gateway-keys.json'), JSON.stringify([{ id: 'GW-DESA01', key: gwKey }], null, 2));

  const ads = [
    ['Pompa Air Portabel untuk Regu MPA', 'Diskon 15% untuk kelompok Masyarakat Peduli Api. Siap pakai untuk pembasahan gambut.', 'Lihat penawaran', 'https://example.com/pompa'],
    ['Pelatihan Pemadaman Kebakaran Gambut', 'Kelas akhir pekan bersama instruktur berpengalaman. Kuota terbatas.', 'Daftar', 'https://example.com/pelatihan'],
    ['Bebas iklan dengan Warga+', 'Rp29.000/bulan: tanpa pop-up, ATLAS AI, dan unduh data historis.', 'Langganan', '/pricing'],
  ];
  for (const a of ads) db.prepare('INSERT INTO ads (title, body, cta, url) VALUES (?,?,?,?)').run(...a);

  for (const [name, amount, msg] of [['Rina', 50000, 'Semoga gambut kita tetap basah'], [null, 250000, null], ['Komunitas Hijau Palangka', 1000000, 'Untuk node di sekolah-sekolah'], ['Andi', 25000, 'Semangat tim Agnitra!']]) {
    db.prepare("INSERT INTO payments (kind, amount, donor_name, message, status) VALUES ('donation', ?, ?, ?, 'paid')").run(amount, name, msg);
  }
  db.prepare("INSERT INTO reports (user_id, lat, lng, h3_sector, kind, note, status) VALUES (?,?,?,?,?,?,?)")
    .run(publikId, fireNode.lat + 0.004, fireNode.lng - 0.003, cellsFor(fireNode.lat, fireNode.lng).h3_sector, 'bau_gambut', 'Tercium bau gambut terbakar dekat kanal, asap tipis.', 'pending');

  console.log(`Seed selesai: ${nodes.length} node, ${db.prepare('SELECT COUNT(*) c FROM readings').get().c} bacaan, node kebakaran demo ${fireNode.id}.`);
  console.log((production ? '' : 'admin@agnitra.id/admin12345 · ') + 'Akun demo: mitra@agnitra.id/mitra12345 · bpbd@agnitra.id/bpbd12345 · warga@agnitra.id/warga12345 · publik@agnitra.id/publik12345');

}

// Isi otomatis bila database masih kosong (mis. cold start di Cloud Functions).
export function seedIfEmpty() {
  if (!db.prepare('SELECT COUNT(*) c FROM users').get().c) seed();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) seed();

function noise(s) { return (rand() + rand() + rand() - 1.5) * 2 * s; }
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
