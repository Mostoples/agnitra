// Simulator node lapangan: mengirim bacaan ke server pusat lewat API ingest, persis seperti firmware.
// Pakai kunci dari data/dev-node-keys.json (dibuat oleh `npm run seed`).
// Jalankan: npm run simulate   (opsional: SERVER=http://localhost:3000 INTERVAL=10)
import fs from 'node:fs';

const SERVER = process.env.SERVER || 'http://localhost:3000';
const INTERVAL = Number(process.env.INTERVAL || 10) * 1000;
const nodes = JSON.parse(fs.readFileSync('data/dev-node-keys.json', 'utf8'));
const state = new Map();

function next(n) {
  // Lanjutkan dari bacaan terakhir di server agar kurva tetap mulus.
  const s = state.get(n.id);
  const jitter = (v, a) => Math.round((v + (Math.random() - 0.5) * a) * 100) / 100;
  return {
    t_surface: jitter(s.t_surface, 0.6), t_30: jitter(s.t_30, 0.3), t_60: jitter(s.t_60, 0.25), t_100: jitter(s.t_100, 0.2),
    soil_moisture: jitter(s.soil_moisture, 0.6), water_table: jitter(s.water_table, 1), co_ppm: Math.max(0.2, jitter(s.co_ppm, s.co_ppm * 0.08)),
    ch4_ppm: Math.max(1.8, jitter(s.ch4_ppm, 0.1)), battery: jitter(s.battery, 0.1),
  };
}

async function tick() {
  for (const n of nodes) {
    const reading = next(n);
    try {
      const r = await fetch(`${SERVER}/api/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Node-Id': n.id, 'X-Node-Key': n.key },
        body: JSON.stringify({ firmware: 'sim-1.0', readings: [reading] }),
      });
      if (!r.ok) console.warn(n.id, r.status, await r.text());
    } catch (e) { console.warn(n.id, e.message); }
  }
  console.log(new Date().toLocaleTimeString(), `${nodes.length} node mengirim data`);
}

// Ambil kondisi terakhir tiap node sebagai titik awal.
const latest = await fetch(`${SERVER}/api/map/nodes`).then((r) => r.json()).catch(() => []);
for (const n of nodes) {
  const l = latest.find((x) => x.id === n.id);
  state.set(n.id, l?.t_100 != null ? l : { t_surface: 30, t_30: 27.5, t_60: 26.8, t_100: 26.2, soil_moisture: 45, water_table: 60, co_ppm: 2, ch4_ppm: 2, battery: 85 });
}
await tick();
setInterval(tick, INTERVAL);
