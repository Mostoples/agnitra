// Membangun grid heksagon H3 daratan Indonesia untuk peta 3D di landing page.
// Sumber: Natural Earth 1:50m (world-atlas, domain publik).
// Jalankan sekali: node scripts/build-hexmap.js <path/countries-50m.json>
import fs from 'node:fs';
import { feature } from 'topojson-client';
import { polygonToCells, cellToLatLng } from 'h3-js';

const RES = 5; // ±252 km² per heksagon
const src = process.argv[2];
if (!src) throw new Error('Pakai: node scripts/build-hexmap.js countries-50m.json');
const topo = JSON.parse(fs.readFileSync(src, 'utf8'));
const indo = feature(topo, topo.objects.countries).features.find((f) => f.properties.name === 'Indonesia');
const polys = indo.geometry.type === 'MultiPolygon' ? indo.geometry.coordinates : [indo.geometry.coordinates];

// Perkiraan kasar sebaran gambut tropis utama (lng, lat). Hanya untuk visual, bukan data ilmiah.
const PEAT = [
  [[100.3, 2.2], [103.8, 1.5], [104.3, 0.3], [104.0, -1.0], [105.8, -2.5], [106.0, -3.5], [104.6, -3.9], [103.2, -1.6], [101.4, 0.0], [100.0, 1.8]],
  [[108.9, 1.5], [110.0, 1.0], [110.2, -1.0], [110.5, -2.9], [109.6, -1.8], [108.9, 0.2]],
  [[111.5, -1.5], [113.5, -1.4], [115.0, -2.0], [115.3, -3.4], [114.4, -3.5], [112.5, -3.4], [111.3, -3.0]],
  [[137.5, -4.5], [140.9, -6.5], [140.9, -8.5], [138.5, -8.2], [137.5, -6.0]],
];
const inside = ([x, y], poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

const cells = new Set();
for (const p of polys) for (const c of polygonToCells(p, RES, true)) cells.add(c);
const out = [...cells].map((h) => {
  const [lat, lng] = cellToLatLng(h);
  return [h, +lat.toFixed(3), +lng.toFixed(3), PEAT.some((poly) => inside([lng, lat], poly)) ? 1 : 0];
});
fs.mkdirSync('server/data', { recursive: true });
fs.writeFileSync('server/data/indonesia-h3-r5.json', JSON.stringify({ res: RES, source: 'Natural Earth 1:50m', cells: out }));
console.log(`${out.length} heksagon, ${out.filter((c) => c[3]).length} di area gambut`);
