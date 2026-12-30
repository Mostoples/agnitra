// Peta 3D Indonesia dari heksagon H3 (res-5) untuk hero landing.
// Tinggi kolom = lahan gambut + status risiko live; pilar cahaya + kartu melayang di sektor terpanas.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const LV = ['#2f9e6b', '#e6b422', '#f07a1a', '#d62f2f'];
const CENTER = { lng: 117.5, lat: -2.2 };
const toXZ = (lat, lng) => [lng - CENTER.lng, -(lat - CENTER.lat)];

const PALETTE = {
  dark: { land: '#3d3129', land2: '#4a3b30', peat: '#9a5f34', peat2: '#b5703c', sea: '#070605', light: 1.15 },
  light: { land: '#e6dbcf', land2: '#d9cabb', peat: '#c48a5a', peat2: '#d79a62', sea: '#f7f3ee', light: 1.25 },
};

export async function initHexMap({ canvas, cards, isDark, labels }) {
  const { call } = await import('/assets/js/backend.js');
  const data = await call('/hexmap');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0xffe7cf, 0x1a0f08, 0.9);
  const sun = new THREE.DirectionalLight(0xffd2a6, 1.6);
  sun.position.set(-20, 40, 25);
  scene.add(hemi, sun);

  // ---- Kolom heksagon (instanced) ----
  const R = 0.074; // jari-jari heksagon res-5 dalam derajat (dengan sedikit celah)
  const geo = new THREE.CylinderGeometry(R, R, 1, 6, 1);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05 });
  const cells = data.cells;
  const mesh = new THREE.InstancedMesh(geo, mat, cells.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 6);
  const heights = new Float32Array(cells.length);
  const rand = mulberry(7);
  cells.forEach(([lat, lng, peat, lvl], i) => {
    const noise = rand();
    let h = 0.05 + noise * 0.05;
    if (peat) h = 0.16 + noise * 0.18;
    if (lvl >= 1) h = [0, 0.55, 1.1, 1.9][lvl] + noise * 0.25;
    heights[i] = h;
  });
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);

  function paint() {
    const p = PALETTE[isDark() ? 'dark' : 'light'];
    const c = new THREE.Color();
    cells.forEach(([, , peat, lvl], i) => {
      if (lvl >= 1) c.set(LV[lvl]);
      else c.set(peat ? (i % 3 ? p.peat : p.peat2) : (i % 4 ? p.land : p.land2));
      mesh.setColorAt(i, c);
    });
    mesh.instanceColor.needsUpdate = true;
    hemi.intensity = p.light;
  }

  // ---- Pilar cahaya & cincin di sektor terpanas ----
  const hot = data.hotspots.map((h) => {
    const [x, z] = toXZ(h.lat, h.lng);
    const color = new THREE.Color(LV[h.level]);
    const tall = [2.5, 4, 5, 6][h.level];
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, tall, 12, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    pillar.position.set(x, tall / 2, z);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.5, 0.025, 8, 64),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 2.1, z);
    const glow = new THREE.PointLight(color, 3, 4, 2);
    glow.position.set(x, 1.6, z);
    scene.add(pillar, ring, glow);
    return { ...h, pos: new THREE.Vector3(x, 2.6, z), ring, pillar };
  });

  // Kartu HTML yang mengikuti posisi 3D
  const peatCount = cells.filter((c) => c[2]).length.toLocaleString();
  function buildCards(labels) {
    cards.innerHTML = hot.map((h, i) => `<div class="hx-card lv-${h.level}" data-i="${i}">
      <span class="hx-k">${labels.levels[h.level]} · ${labels.score} ${Math.round(h.score)}</span>
      <b>${h.name}</b>
      <span class="hx-v">−100 cm ${h.t_100 ?? '–'}°C · CO ${Math.round(h.co_ppm ?? 0)} ppm</span></div>`).join('')
    + `<div class="hx-card hx-static" data-anchor="sumatra"><span class="hx-k">${labels.grid}</span><b>H3 · res 7 ≈ 5 km²</b></div>`
    + `<div class="hx-card hx-static" data-anchor="papua"><span class="hx-k">${labels.peat}</span><b>${peatCount} ${labels.sectors}</b></div>`;
  }
  buildCards(labels);
  const anchors = {
    sumatra: new THREE.Vector3(...xyz(0.4, 101.5, 0.6)),
    papua: new THREE.Vector3(...xyz(-6.8, 139.2, 0.6)),
  };

  // ---- Kamera, ukuran, animasi ----
  let w = 0, h = 0, mx = 0, my = 0, intro = 0;
  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Layar lebar: geser peta ke kanan agar judul hero di kiri tetap terbaca.
    if (w > 900) camera.setViewOffset(w, h, -w * 0.26, -h * 0.03, w, h);
    else camera.setViewOffset(w, h, w * 0.05, h * 0.2, w, h); // ponsel: peta naik ke atas judul
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; });
  resize();
  paint();

  const v = new THREE.Vector3();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let running = true;
  function frame(t) {
    const s = t / 1000;
    intro = reduced ? 1 : Math.min(1, intro + 0.012);
    const e = 1 - Math.pow(1 - intro, 3);
    // Kolom tumbuh saat intro, kolom berisiko bernapas pelan.
    cells.forEach(([lat, lng, , lvl], i) => {
      const [x, z] = toXZ(lat, lng);
      const breathe = lvl >= 2 ? 1 + 0.08 * Math.sin(s * 2 + i) : 1;
      m4.compose(v.set(x, 0, z), q, new THREE.Vector3(1, Math.max(0.001, heights[i] * e * breathe), 1));
      mesh.setMatrixAt(i, m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
    for (const hs of hot) {
      const k = (s * 0.6) % 1;
      hs.ring.scale.setScalar(0.6 + k * 1.4);
      hs.ring.material.opacity = 0.9 * (1 - k);
      hs.pillar.material.opacity = 0.35 + 0.2 * Math.sin(s * 3);
    }
    const sway = reduced ? 0 : Math.sin(s * 0.15) * 2;
    const scrollK = Math.min(1, scrollY / innerHeight);
    camera.position.set(-1 + sway + mx * 3, 22 - scrollK * 6 - my * 2, 25 - scrollK * 5);
    camera.lookAt(-2.5 + mx * 0.6, 0, -1.2);

    renderer.render(scene, camera);
    // Posisi kartu
    cards.querySelectorAll('.hx-card').forEach((el) => {
      const p = el.dataset.anchor ? anchors[el.dataset.anchor] : hot[Number(el.dataset.i)].pos;
      v.copy(p).project(camera);
      // Di layar lebar, sembunyikan kartu yang jatuh di area judul hero (kiri).
      const sx = (v.x + 1) / 2;
      const sy = (1 - v.y) / 2;
      const visible = v.z < 1 && sx > (w > 900 ? 0.5 : 0.12) && sx < 0.95 && sy > (w > 900 ? 0.12 : 0.22) && sy < (w > 900 ? 0.95 : 0.36);
      el.style.opacity = visible ? Math.min(1, e * 1.4) * (1 - scrollK) : 0;
      el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -115%)`;
    });
    if (running) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Hemat daya: berhenti saat hero tidak terlihat.
  addEventListener('scroll', () => {
    const should = scrollY < innerHeight * 1.3;
    if (should && !running) { running = true; requestAnimationFrame(frame); }
    running = should;
  }, { passive: true });

  return { repaint: paint, setLabels: buildCards };
}

function xyz(lat, lng, y) { const [x, z] = toXZ(lat, lng); return [x, y, z]; }
function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
