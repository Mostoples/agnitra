// Mesin skor risiko kebakaran gambut bawah permukaan.
//
// Bara gambut (smouldering) merambat di bawah permukaan pada 200-600 °C dan sering tidak
// terlihat dari atas. Tanda awalnya: lapisan dalam menghangat lebih cepat dari permukaan
// (gradien terbalik), CO naik sebelum ada asap terlihat, dan gambut mengering (muka air turun).
// Skor 0-100 dipetakan ke 4 status ala BNPB: Normal, Waspada, Siaga, Awas.

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ramp = (x, lo, hi) => (x == null || Number.isNaN(x) ? 0 : clamp01((x - lo) / (hi - lo)));

export function scoreReading(r) {
  const deep = Math.max(r.t_30 ?? -99, r.t_60 ?? -99, r.t_100 ?? -99);
  const surface = r.t_surface ?? 30;

  // 1) Suhu lapisan dalam. Gambut normal ±24-30 °C; >45 °C sudah tidak wajar.
  const heat = ramp(deep, 32, 70);
  // 2) Gradien terbalik: dalam lebih panas daripada permukaan, ciri khas bara bawah tanah.
  const inversion = ramp(deep - surface, 2, 20);
  // 3) Gas pembakaran tidak sempurna dari laser gas sensing.
  const co = ramp(r.co_ppm, 9, 150);
  const ch4 = ramp(r.ch4_ppm, 2.5, 25);
  // 4) Kerentanan: gambut kering dan muka air tanah dalam.
  const dry = Math.max(ramp(40 - (r.soil_moisture ?? 60), 0, 25), ramp(r.water_table, 40, 100));

  let score = 100 * (0.34 * heat + 0.22 * inversion + 0.26 * co + 0.08 * ch4 + 0.10 * dry);

  // Konfirmasi silang: panas dalam + CO tinggi bersamaan adalah indikasi kuat.
  if (heat > 0.5 && co > 0.4) score = Math.max(score, 78);
  score = Math.round(Math.min(100, score) * 10) / 10;

  return { risk_score: score, risk_level: levelOf(score) };
}

export function levelOf(score) {
  if (score >= 70) return 3;
  if (score >= 45) return 2;
  if (score >= 22) return 1;
  return 0;
}

export function explain(r) {
  const out = [];
  const deep = Math.max(r.t_30 ?? -99, r.t_60 ?? -99, r.t_100 ?? -99);
  if (deep >= 40) out.push(`suhu lapisan dalam ${deep.toFixed(1)} °C`);
  if (deep - (r.t_surface ?? 30) >= 4) out.push('gradien suhu terbalik (dalam lebih panas)');
  if ((r.co_ppm ?? 0) >= 25) out.push(`CO ${Math.round(r.co_ppm)} ppm`);
  if ((r.ch4_ppm ?? 0) >= 5) out.push(`CH4 ${r.ch4_ppm.toFixed(1)} ppm`);
  if ((r.soil_moisture ?? 100) < 30) out.push(`gambut kering (${Math.round(r.soil_moisture)}% VWC)`);
  if ((r.water_table ?? 0) > 60) out.push(`muka air tanah -${Math.round(r.water_table)} cm`);
  return out.length ? out.join(', ') : 'tidak ada anomali';
}
