// Landing Agnitra: i18n (ID/EN), tema terang/gelap, latar heksagon H3, animasi gulir, dan data live.

const T = {
  id: {
    'pl.caption': 'Memetakan sektor H3 · Agnitra',
    'nav.problem': 'Masalah', 'nav.node': 'Node', 'nav.sector': 'Sektor', 'nav.flow': 'Alur', 'nav.plans': 'Paket', 'nav.map': 'Peta live',
    'nav.login': 'Masuk', 'nav.dashboard': 'Dashboard',
    'hero.tag': 'Sistem peringatan dini kebakaran gambut',
    'hero.ro1': 'Node aktif', 'hero.ro2': 'Sektor Siaga/Awas',
    'hero.l1': 'Deteksi.', 'hero.l2': 'Peringatkan.', 'hero.l3': 'Lindungi.',
    'hero.sub': 'Agnitra: sistem peringatan dini berbasis sektor untuk mendeteksi kebakaran gambut bawah permukaan, dengan jaringan sensor multi-kedalaman dan penginderaan gas laser jarak jauh.',
    'hero.cta1': 'Buka peta risiko', 'hero.cta2': 'Lihat cara kerjanya',
    'hero.m1k': 'Kedalaman ukur', 'hero.m1v': '0 · 30 · 60 · 100 cm',
    'hero.m2k': 'Gas', 'hero.m2v': 'CO · CH₄ (TDLAS)', 'hero.m3k': 'Grid sektor',
    marquee: ['Bara gambut 200–600 °C di bawah permukaan', 'Status: Normal · Waspada · Siaga · Awas', 'Grid sektor H3 res-7 ≈ 5 km²', 'Data setiap 5–30 menit via LoRa / 4G', 'Node publik = poin untuk pemilik', 'Sirene otomatis untuk pemukiman terdekat', 'ATLAS AI untuk analisis interaktif', 'Data terbuka menuju big data gambut Indonesia'],
    'prob.eyebrow': 'Masalah',
    'prob.title': '<span class="k-line">Api gambut tidak</span><span class="k-line"><em class="grad-text">menyala di permukaan.</em></span><span class="k-line">Ia membara di bawahnya.</span>',
    'prob.lead': 'Satelit baru melihat hotspot ketika api sudah muncul. Pada gambut, pembakaran membara merambat di bawah tanah selama berhari-hari, menembus di bawah kanal dan jalan, lalu muncul di tempat tak terduga. Saat terlihat, kabut asap sudah terlanjur terjadi.',
    'prob.s1k': 'Kedalaman bara', 'prob.s1d': 'Pembakaran membara bisa terjadi hingga satu meter di bawah permukaan, tak terlihat dari udara.',
    'prob.s2k': 'Suhu smouldering', 'prob.s2d': 'Bara gambut bertahan pada 200–600 °C dan sangat sulit dipadamkan bila terlambat.',
    'prob.s3u': 'jam', 'prob.s3k': 'Waktu peringatan dini', 'prob.s3d': 'Dalam simulasi Agnitra, anomali bawah tanah terdeteksi ±40 jam sebelum asap terlihat.',
    'prob.p1': 'Hotspot satelit terlambat untuk api bawah permukaan.',
    'prob.p2': 'Patroli manual tidak mampu menjangkau lahan gambut yang luas.',
    'prob.p3': 'Data sensor tersebar dan tidak bisa dibandingkan antarwilayah.',
    'prob.p4': 'Indonesia memiliki ±13 juta ha gambut tropis, salah satu yang terluas di dunia.',
    'node.eyebrow': 'Node sensor',
    'node.title': 'Satu tiang. <span class="grad-text">Empat kedalaman.</span>',
    'node.lead': 'Gulir untuk membongkar node. Setiap komponen dirancang untuk lahan gambut terpencil: hemat daya, tahan air, dan mudah dipasang regu desa.',
    'node.p1t': 'Daya surya + LoRa / 4G', 'node.p1d': 'Panel 20 W, baterai LiFePO₄ untuk 7 hari tanpa matahari, dan uplink ke server pusat.',
    'node.p2t': 'Kepala laser TDLAS', 'node.p2d': 'Memindai CO dan CH₄ sepanjang jalur puluhan meter, menangkap gas sebelum asap terlihat.',
    'node.p3t': 'Unit kontrol', 'node.p3d': 'Validasi data di tepi jaringan, buffer offline, dan kunci API unik per node.',
    'node.p4t': 'Probe multi-kedalaman', 'node.p4d': 'Termistor di permukaan, −30, −60, −100 cm, serta kelembapan dan muka air tanah. Mendeteksi gradien suhu terbalik.',
    'sec.eyebrow': 'Berbasis sektor',
    'sec.title': 'Setiap sektor <span class="grad-text">punya status.</span>',
    'sec.lead': 'Pembacaan node dipetakan ke grid heksagonal H3 dari Uber. Sektor res-7 (±5 km²) menjadi unit peringatan; sel res-9 menandai posisi node. Grid seragam membuat data mudah dibandingkan, diagregasi, dan dianalisis sebagai big data.',
    'sec.t0': 'Normal', 'sec.t1': 'Anomali', 'sec.t2': 'Bara', 'sec.t3': 'Awas',
    'sec.n0': 'Semua sektor normal. Node melapor setiap 30 menit.',
    'sec.n1': 'Lapisan −100 cm menghangat dan gambut mengering: sektor naik ke Waspada.',
    'sec.n2': 'Gradien suhu terbalik + CO naik: Siaga. Pemilik node dan BPBD menerima notifikasi.',
    'sec.n3': 'Panas dalam dan CO terkonfirmasi: Awas. Sirene pemukiman di cincin sektor sekitar menyala otomatis.',
    'flow.eyebrow': 'Cara kerja', 'flow.title': 'Dari bara ke <span class="grad-text">sirene desa.</span>',
    'flow.k1': 'Node', 'flow.t1': 'Ukur', 'flow.d1': 'Node bertenaga surya mengirim suhu multi-kedalaman, kelembapan, dan gas setiap 5–30 menit.',
    'flow.k2': 'Server pusat', 'flow.t2': 'Kumpulkan', 'flow.d2': 'Semua node mengunggah ke server Agnitra: validasi, penyimpanan time-series, dan API terbuka.',
    'flow.k3': 'Mesin risiko', 'flow.t3': 'Nilai', 'flow.d3': 'Panas dalam, gradien terbalik, CO/CH₄, dan kekeringan digabung menjadi skor 0–100 per sektor.',
    'flow.k4': 'Peringatan', 'flow.t4': 'Bertindak', 'flow.d4': 'Peta publik, ATLAS AI, notifikasi, dan perangkat sirene di pemukiman terdekat aktif seketika.',
    'atlas.title': 'Tanya data. <span class="grad-text">Dapat jawaban.</span>',
    'atlas.lead': 'ATLAS adalah asisten AI interaktif untuk pelanggan Agnitra. Ia membaca kondisi sektor dan node secara langsung, lalu menjelaskannya dalam bahasa yang mudah dipahami.',
    'atlas.f1': 'Ringkasan risiko sektor yang Anda pantau', 'atlas.f2': 'Analisis tren 24 jam per node', 'atlas.f3': 'Langkah keselamatan sesuai status',
    'atlas.q1': 'Bagaimana kondisi di sekitar Pulang Pisau sekarang?',
    'atlas.a1': '1 sektor berstatus <b>Awas</b>. Node AGN-0003 mencatat −100 cm di 71 °C dengan CO 180 ppm, pola khas bara gambut. Dua sektor tetangga <b>Waspada</b>.',
    'atlas.q2': 'Apa yang harus dilakukan warga?',
    'atlas.a2': 'Jauhi area sektor Awas, siapkan masker, dan hubungi <b>BPBD/Manggala Agni</b>. Regu MPA dapat mulai membasahi gambut di sekitar kanal.',
    'plans.eyebrow': 'Untuk siapa', 'plans.title': 'Satu jaringan, <span class="grad-text">banyak penjaga.</span>',
    'plans.lead': 'Gratis untuk masyarakat, berlangganan untuk yang butuh lebih, dan dua cara memiliki node: beli perangkat, atau langganan software dan dapat node.',
    'plans.a1k': 'Masyarakat', 'plans.a1t': 'Publik & Warga+', 'plans.a1d': 'Masuk dengan Google, pantau sektor sekitar, laporkan asap, kumpulkan poin. Warga+ tanpa iklan dan dengan ATLAS.',
    'plans.a1p': 'Gratis <small>· Warga+ Rp29rb/bln</small>', 'plans.a1c': 'Mulai gratis →',
    'plans.a2k': 'Pemilik lahan', 'plans.a2t': 'Mitra Node', 'plans.a2d': 'Kelola node sendiri, atur publik/privat, riwayat penuh, sirene desa, dan poin x2 untuk node publik.',
    'plans.a2p': 'Rp149rb <small>/ bln / lokasi</small>', 'plans.a2c': 'Beli node atau langganan →',
    'plans.a3k': 'Pemerintah & industri', 'plans.a3t': 'Instansi', 'plans.a3d': 'BPBD, Manggala Agni, perkebunan, dan riset: API, ekspor big data, dashboard regional, dan SLA.',
    'plans.a3p': 'Rp2,5jt+ <small>/ bln</small>', 'plans.a3c': 'Lihat paket →',
    'imp.eyebrow': 'Live dari server', 'imp.title': 'Jaringan yang <span class="grad-text">terus tumbuh.</span>',
    'imp.k1': 'Node terpasang', 'imp.k2': 'Sektor H3 terpantau', 'imp.k3': 'Data terkumpul', 'imp.k4': 'Sektor Siaga / Awas',
    'cta.eyebrow': 'Bergabung', 'cta.title': 'Jaga gambut <span class="grad-text">tetap basah.</span>',
    'cta.lead': 'Donasi membiayai node di sekolah dan desa rawan. Setiap node publik memperluas mata kita semua.',
    'cta.b1': 'Donasi sekarang', 'cta.b2': 'Tentang Agnitra',
    'foot.tag': 'Peringatan dini kebakaran gambut', 'foot.about': 'Tentang',
    levels: ['Normal', 'Waspada', 'Siaga', 'Awas'],
    hx: { score: 'skor', grid: 'Sektor peringatan', peat: 'Heksagon lahan gambut', sectors: 'sel H3' },
  },
  en: {
    'pl.caption': 'Mapping H3 sectors · Agnitra',
    'nav.problem': 'Problem', 'nav.node': 'Node', 'nav.sector': 'Sectors', 'nav.flow': 'Flow', 'nav.plans': 'Plans', 'nav.map': 'Live map',
    'nav.login': 'Sign in', 'nav.dashboard': 'Dashboard',
    'hero.tag': 'Peat fire early warning system',
    'hero.ro1': 'Active nodes', 'hero.ro2': 'Sectors on alert',
    'hero.l1': 'Detect.', 'hero.l2': 'Warn.', 'hero.l3': 'Protect.',
    'hero.sub': 'Agnitra: a sector-based early warning system for underground peat fire detection using multi-depth sensor networks and remote laser gas sensing.',
    'hero.cta1': 'Open the risk map', 'hero.cta2': 'See how it works',
    'hero.m1k': 'Sensing depths', 'hero.m1v': '0 · 30 · 60 · 100 cm',
    'hero.m2k': 'Gases', 'hero.m2v': 'CO · CH₄ (TDLAS)', 'hero.m3k': 'Sector grid',
    marquee: ['Peat smoulders at 200–600 °C below ground', 'Status: Normal · Watch · Alert · Danger', 'H3 res-7 sector ≈ 5 km²', 'Readings every 5–30 min via LoRa / 4G', 'Public nodes earn owners points', 'Automatic sirens for nearby villages', 'ATLAS AI for interactive analysis', 'Open data towards peatland big data'],
    'prob.eyebrow': 'Problem',
    'prob.title': '<span class="k-line">Peat fires don’t</span><span class="k-line"><em class="grad-text">burn on the surface.</em></span><span class="k-line">They smoulder beneath it.</span>',
    'prob.lead': 'Satellites only see hotspots once flames break through. In peat, smouldering combustion creeps underground for days, passes beneath canals and roads, and surfaces where nobody expects it. By the time it is visible, the haze has already begun.',
    'prob.s1k': 'Burn depth', 'prob.s1d': 'Smouldering can run up to a metre below the surface, invisible from the air.',
    'prob.s2k': 'Smouldering temperature', 'prob.s2d': 'Peat embers persist at 200–600 °C and are very hard to extinguish once established.',
    'prob.s3u': 'hours', 'prob.s3k': 'Early-warning lead time', 'prob.s3d': 'In Agnitra’s simulation, the underground anomaly is flagged ~40 hours before smoke appears.',
    'prob.p1': 'Satellite hotspots come too late for below-ground fire.',
    'prob.p2': 'Manual patrols cannot cover vast peatlands.',
    'prob.p3': 'Sensor data is scattered and not comparable across regions.',
    'prob.p4': 'Indonesia holds ~13 million ha of tropical peat, among the largest in the world.',
    'node.eyebrow': 'Sensor node',
    'node.title': 'One mast. <span class="grad-text">Four depths.</span>',
    'node.lead': 'Scroll to take the node apart. Every part is built for remote peatland: low power, waterproof, and easy for village crews to install.',
    'node.p1t': 'Solar power + LoRa / 4G', 'node.p1d': '20 W panel, LiFePO₄ battery for 7 sunless days, and uplink to the central server.',
    'node.p2t': 'TDLAS laser head', 'node.p2d': 'Scans CO and CH₄ along a path of tens of metres, catching gases before smoke is visible.',
    'node.p3t': 'Control unit', 'node.p3d': 'Edge validation, offline buffering, and a unique API key per node.',
    'node.p4t': 'Multi-depth probe', 'node.p4d': 'Thermistors at surface, −30, −60, −100 cm plus moisture and water table. Detects inverted temperature gradients.',
    'sec.eyebrow': 'Sector-based',
    'sec.title': 'Every sector <span class="grad-text">has a status.</span>',
    'sec.lead': 'Node readings are mapped onto Uber’s H3 hexagonal grid. Res-7 sectors (~5 km²) are the warning unit; res-9 cells mark node positions. A uniform grid makes data comparable, aggregatable, and ready for big-data analysis.',
    'sec.t0': 'Normal', 'sec.t1': 'Anomaly', 'sec.t2': 'Smoulder', 'sec.t3': 'Danger',
    'sec.n0': 'All sectors normal. Nodes report every 30 minutes.',
    'sec.n1': 'The −100 cm layer warms and the peat dries out: the sector rises to Watch.',
    'sec.n2': 'Inverted gradient + rising CO: Alert. Node owners and the disaster agency are notified.',
    'sec.n3': 'Deep heat and CO confirmed: Danger. Village sirens in the surrounding ring of sectors switch on automatically.',
    'flow.eyebrow': 'How it works', 'flow.title': 'From ember to <span class="grad-text">village siren.</span>',
    'flow.k1': 'Node', 'flow.t1': 'Measure', 'flow.d1': 'Solar-powered nodes send multi-depth temperature, moisture and gas every 5–30 minutes.',
    'flow.k2': 'Central server', 'flow.t2': 'Collect', 'flow.d2': 'Every node uploads to the Agnitra server: validation, time-series storage and an open API.',
    'flow.k3': 'Risk engine', 'flow.t3': 'Assess', 'flow.d3': 'Deep heat, inverted gradient, CO/CH₄ and dryness combine into a 0–100 score per sector.',
    'flow.k4': 'Warning', 'flow.t4': 'Act', 'flow.d4': 'Public map, ATLAS AI, notifications and sirens in the nearest settlements fire instantly.',
    'atlas.title': 'Ask the data. <span class="grad-text">Get answers.</span>',
    'atlas.lead': 'ATLAS is the interactive AI assistant for Agnitra subscribers. It reads live sector and node conditions and explains them in plain language.',
    'atlas.f1': 'Risk summaries for the sectors you watch', 'atlas.f2': '24-hour trend analysis per node', 'atlas.f3': 'Safety steps matched to each status',
    'atlas.q1': 'What’s the situation around Pulang Pisau right now?',
    'atlas.a1': '1 sector is at <b>Danger</b>. Node AGN-0003 reads 71 °C at −100 cm with 180 ppm CO, a classic smouldering signature. Two neighbouring sectors are on <b>Watch</b>.',
    'atlas.q2': 'What should residents do?',
    'atlas.a2': 'Stay clear of the Danger sector, prepare masks, and contact the <b>local disaster agency / Manggala Agni</b>. Fire-care crews can start rewetting peat along the canals.',
    'plans.eyebrow': 'Who it’s for', 'plans.title': 'One network, <span class="grad-text">many guardians.</span>',
    'plans.lead': 'Free for the public, subscriptions for those who need more, and two ways to own a node: buy the hardware, or subscribe to the software and get a node.',
    'plans.a1k': 'Public', 'plans.a1t': 'Public & Warga+', 'plans.a1d': 'Sign in with Google, watch nearby sectors, report smoke, earn points. Warga+ removes ads and unlocks ATLAS.',
    'plans.a1p': 'Free <small>· Warga+ IDR 29k/mo</small>', 'plans.a1c': 'Start free →',
    'plans.a2k': 'Landowners', 'plans.a2t': 'Node Partner', 'plans.a2d': 'Manage your own nodes, set public/private, full history, village sirens, and 2× points for public nodes.',
    'plans.a2p': 'IDR 149k <small>/ mo / site</small>', 'plans.a2c': 'Buy a node or subscribe →',
    'plans.a3k': 'Government & industry', 'plans.a3t': 'Institution', 'plans.a3d': 'Disaster agencies, fire brigades, plantations and research: API, big-data export, regional dashboards and SLA.',
    'plans.a3p': 'IDR 2.5M+ <small>/ mo</small>', 'plans.a3c': 'See plans →',
    'imp.eyebrow': 'Live from the server', 'imp.title': 'A network that <span class="grad-text">keeps growing.</span>',
    'imp.k1': 'Nodes deployed', 'imp.k2': 'H3 sectors monitored', 'imp.k3': 'Readings collected', 'imp.k4': 'Sectors on Alert / Danger',
    'cta.eyebrow': 'Join', 'cta.title': 'Keep the peat <span class="grad-text">wet.</span>',
    'cta.lead': 'Donations fund nodes at schools and vulnerable villages. Every public node widens everyone’s view.',
    'cta.b1': 'Donate now', 'cta.b2': 'About Agnitra',
    'foot.tag': 'Peat fire early warning', 'foot.about': 'About',
    levels: ['Normal', 'Watch', 'Alert', 'Danger'],
    hx: { score: 'score', grid: 'Warning sector', peat: 'Peatland hexagons', sectors: 'H3 cells' },
  },
};

const LV_COLORS = ['#2f9e6b', '#e6b422', '#f07a1a', '#d62f2f'];
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage diblokir */ } },
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Bahasa ----------
let hex3d = null;
let lang = store.get('agn_lang') || (navigator.language?.startsWith('id') ? 'id' : 'en');
let simStep = 0;
function applyLang(l) {
  lang = T[l] ? l : 'id';
  document.documentElement.lang = lang;
  const d = T[lang];
  $$('[data-i18n]').forEach((el) => { if (d[el.dataset.i18n] != null) el.textContent = d[el.dataset.i18n]; });
  $$('[data-i18n-html]').forEach((el) => { if (d[el.dataset.i18nHtml] != null) el.innerHTML = d[el.dataset.i18nHtml]; });
  $$('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
  const items = [...d.marquee, ...d.marquee];
  $('#marquee').innerHTML = items.map((s) => `<span>${s}</span>`).join('');
  $('#legend').innerHTML = d.levels.map((n, i) => `<span><i style="background:${LV_COLORS[i]}"></i>${n}</span>`).join('');
  $('#simNote').textContent = d['sec.n' + simStep];
  document.title = lang === 'id' ? 'Agnitra · Peringatan Dini Kebakaran Gambut' : 'Agnitra · Peat Fire Early Warning';
  if (window.__authLabel) $('#authBtn').textContent = d[window.__authLabel];
  store.set('agn_lang', lang);
  hex3d?.setLabels({ levels: d.levels, ...d.hx });
}
$$('[data-lang]').forEach((b) => b.addEventListener('click', () => applyLang(b.dataset.lang)));

// ---------- Tema ----------
const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : !matchMedia('(prefers-color-scheme: light)').matches;
};
function syncThemeIcon() { $('#themeBtn').innerHTML = isDark() ? SUN : MOON; }
$('#themeBtn').addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  store.set('agn_theme', next);
  syncThemeIcon();
  hex3d?.repaint();
});
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { syncThemeIcon(); hex3d?.repaint(); });

// ---------- Latar: medan heksagon dengan bara yang merambat ----------
function hexField() {
  const cv = $('#hexfield');
  const ctx = cv.getContext('2d');
  let w, h, cells = [], R = 34;
  const embers = [];
  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    w = cv.width = innerWidth * dpr; h = cv.height = innerHeight * dpr;
    cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
    R = 34 * dpr;
    cells = [];
    const dx = Math.sqrt(3) * R, dy = 1.5 * R;
    for (let row = -1, y = 0; y < h + R * 2; row++, y = row * dy) {
      for (let x = (row % 2 ? dx / 2 : 0) - dx; x < w + dx; x += dx) cells.push({ x, y, heat: 0 });
    }
  }
  function spawn() {
    embers.push({ x: w * (0.45 + Math.random() * 0.5), y: h * (0.25 + Math.random() * 0.6), r: 0, life: 1 });
  }
  let t0 = performance.now(), mx = -1e4, my = -1e4;
  addEventListener('pointermove', (e) => { const dpr = w / innerWidth; mx = e.clientX * dpr; my = e.clientY * dpr; });
  function draw(now) {
    const dt = Math.min(50, now - t0); t0 = now;
    const dark = isDark();
    ctx.clearRect(0, 0, w, h);
    if (Math.random() < 0.012 && embers.length < 4) spawn();
    for (const e of embers) { e.r += dt * 0.06 * (w / innerWidth); e.life -= dt / 9000; }
    for (let i = embers.length - 1; i >= 0; i--) if (embers[i].life <= 0) embers.splice(i, 1);
    const k = Math.min(1, scrollY / innerHeight);
    const scrollFade = window.__hex3d ? 0.15 + 0.6 * k : Math.max(0.25, 1 - k * 0.83);
    for (const c of cells) {
      let heat = 0;
      for (const e of embers) {
        const d = Math.hypot(c.x - e.x, c.y - e.y);
        heat = Math.max(heat, Math.max(0, 1 - Math.abs(d - e.r) / (R * 3)) * e.life, Math.max(0, 1 - d / (R * 2.2)) * e.life * 0.9);
      }
      heat = Math.max(heat, Math.max(0, 1 - Math.hypot(c.x - mx, c.y - my) / (R * 3)) * 0.5);
      c.heat += (heat - c.heat) * 0.08;
      const a = (dark ? 0.06 : 0.08) + c.heat * 0.5;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = Math.PI / 6 + (k * Math.PI) / 3;
        const px = c.x + (R - 2) * Math.cos(ang), py = c.y + (R - 2) * Math.sin(ang);
        k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
      if (c.heat > 0.04) {
        const lv = c.heat > 0.6 ? 3 : c.heat > 0.4 ? 2 : c.heat > 0.2 ? 1 : 0;
        ctx.fillStyle = hexA(LV_COLORS[lv], c.heat * 0.28 * scrollFade);
        ctx.fill();
      }
      ctx.strokeStyle = dark ? `rgba(255,190,140,${a * scrollFade})` : `rgba(120,70,30,${a * scrollFade})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (!reduced) requestAnimationFrame(draw);
  }
  resize();
  addEventListener('resize', resize);
  spawn();
  requestAnimationFrame(draw);
}
const hexA = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

// ---------- Simulasi sektor H3 ----------
const SIM = [
  // level per heksagon untuk 4 tahap (indeks heksagon 0..18, pusat = 0)
  () => 0,
  (i) => (i === 0 ? 1 : 0),
  (i) => (i === 0 ? 2 : i <= 6 && i % 2 ? 1 : 0),
  (i) => (i === 0 ? 3 : i <= 6 ? 2 : i % 3 === 0 ? 1 : 0),
];
function sectorSim() {
  const svg = $('#hexSvg');
  const R = 46, cx = 230, cy = 200;
  const axial = [[0, 0]];
  const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  for (let ring = 1; ring <= 2; ring++) {
    let q = -ring, r = ring; // mulai dari arah 4 * ring
    for (const [dq, dr] of dirs) for (let s = 0; s < ring; s++) { axial.push([q, r]); q += dq; r += dr; }
  }
  const pts = (x, y) => Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 6 + (k * Math.PI) / 3; return `${(x + (R - 1) * Math.cos(a)).toFixed(1)},${(y + (R - 1) * Math.sin(a)).toFixed(1)}`; }).join(' ');
  svg.innerHTML = axial.map(([q, r], i) => {
    const x = cx + R * Math.sqrt(3) * (q + r / 2), y = cy + R * 1.5 * r;
    return `<polygon data-i="${i}" points="${pts(x, y)}" fill="${LV_COLORS[0]}" fill-opacity=".75"/>` +
      (i === 0 || i === 3 || i === 9 || i === 14 ? `<circle cx="${x}" cy="${y}" r="5" fill="#fff" opacity=".9"/>` : '');
  }).join('') + `<g transform="translate(${cx + R * Math.sqrt(3) * 2.2},${cy - R * 2.6})"><rect x="-10" y="-10" width="20" height="20" rx="4" fill="#fff" opacity=".9"/><path d="M-5 4 L0 -5 L5 4 Z" fill="#d62f2f"/></g>`;
  const set = (step) => {
    simStep = step;
    $$('polygon', svg).forEach((p) => { p.setAttribute('fill', LV_COLORS[SIM[step](Number(p.dataset.i))]); });
    $$('#simSeg button').forEach((b) => b.classList.toggle('on', Number(b.dataset.step) === step));
    $('#simNote').textContent = T[lang]['sec.n' + step];
  };
  $$('#simSeg button').forEach((b) => b.addEventListener('click', () => { clearInterval(auto); set(Number(b.dataset.step)); }));
  let auto = null;
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !auto && !reduced) auto = setInterval(() => set((simStep + 1) % 4), 2600);
    if (!e.isIntersecting && auto) { clearInterval(auto); auto = null; }
  }, { threshold: 0.4 });
  io.observe(svg);
  set(0);
}

// ---------- Animasi gulir ----------
function counters(root = document) {
  $$('.count', root).forEach((el) => {
    if (el.dataset.done) return;
    const to = Number(el.dataset.to) || 0;
    el.dataset.done = '1';
    const fmt = (v) => Math.round(v).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
    if (reduced || !window.gsap) { el.textContent = fmt(to); return; }
    const o = { v: 0 };
    gsap.to(o, { v: to, duration: 1.8, ease: 'power3.out', onUpdate: () => { el.textContent = fmt(o.v); } });
  });
}

function scrollFx() {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    counters(e.target);
    io.unobserve(e.target);
  }), { threshold: 0.15 });
  $$('.reveal').forEach((el) => io.observe(el));

  // nav sembunyi saat gulir turun, rail progres per bagian
  let lastY = 0;
  const sections = $$('main section[data-label]');
  const onScroll = () => {
    const y = scrollY;
    $('#lnav').classList.toggle('scrolled', y > 40);
    $('#lnav').classList.toggle('hide', y > lastY && y > 500 && !$('#navLinks').classList.contains('open'));
    lastY = y;
    const max = document.documentElement.scrollHeight - innerHeight;
    $('#railBar').style.width = (100 * y) / Math.max(1, max) + '%';
    $('#rail').classList.toggle('on', y > innerHeight * 0.5);
    let cur = sections[0];
    for (const s of sections) if (s.getBoundingClientRect().top < innerHeight * 0.45) cur = s;
    $('#railLabel').textContent = cur.dataset.label;
    $$('#navLinks a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + cur.id));
    nodeExplode();
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (window.Lenis && !reduced) {
    const lenis = new Lenis({ lerp: 0.1 });
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
    $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
      const target = $(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      $('#navLinks').classList.remove('open');
      lenis.scrollTo(target, { offset: 0 });
    }));
  }
}

// Node "meledak" mengikuti progres gulir pada bagian yang di-pin.
const OFFSETS = [-150, -90, -40, 110]; // tiap part: surya, kepala+unit, tiang, probe
function nodeExplode() {
  const sec = $('#node');
  if (innerWidth <= 900) return;
  const rect = sec.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, -rect.top / (rect.height - innerHeight)));
  const e = p < 0.15 ? 0 : Math.min(1, (p - 0.15) / 0.45); // bongkar
  const ease = 1 - Math.pow(1 - e, 3);
  $$('#nodeSvg .part').forEach((g) => { g.style.transform = `translateY(${OFFSETS[g.dataset.part] * ease}px)`; });
  $$('#nodeSvg .callout').forEach((c) => { c.style.opacity = Math.max(0, (e - 0.5) * 2); });
  const active = Math.min(3, Math.floor(p * 4.2));
  $$('#specList .spec').forEach((s) => s.classList.toggle('on', Number(s.dataset.i) === active));
  const blob = $('#emberBlob');
  blob.setAttribute('r', 60 + 50 * p);
  blob.setAttribute('opacity', 0.4 + 0.5 * p);
}

// ---------- Hero intro & preloader ----------
function intro() {
  const lines = $$('.hero-title .split');
  let n = 0;
  const tick = setInterval(() => {
    n = Math.min(100, n + 4 + Math.random() * 9);
    $('#plNum').textContent = Math.floor(n);
    $('#plBar').style.width = n + '%';
    if (n >= 100) {
      clearInterval(tick);
      $('#preloader').classList.add('done');
      document.body.classList.remove('is-loading');
      if (window.gsap && !reduced) {
        gsap.from(lines, { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: 0.09 });
        gsap.from('.hero-top > *', { opacity: 0, y: -12, duration: 1, delay: 0.4, stagger: 0.1 });
      }
      setTimeout(() => $$('.hero .reveal').forEach((el) => el.classList.add('in')), 350);
    }
  }, reduced ? 1 : 45);
}

// ---------- Data live & sesi ----------
async function live() {
  try {
    const { call } = await import('/assets/js/backend.js');
    const [me, stats, model] = await Promise.all([call('/me'), call('/stats'), call('/sketchfab/model').catch(() => null)]);
    if (me.user) {
      window.__authLabel = 'nav.dashboard';
      $('#authBtn').href = '/dashboard';
      $('#authBtn').textContent = T[lang]['nav.dashboard'];
    }
    $('#roNodes').textContent = stats.nodes;
    $('#roAlert').textContent = stats.sectors_alert;
    $('#stNodes').dataset.to = stats.nodes;
    $('#stSectors').dataset.to = stats.sectors;
    $('#stReadings').dataset.to = stats.readings;
    $('#stAlert').dataset.to = stats.sectors_alert;
    if (model?.uid) {
      $('#modelWrap').classList.remove('hidden');
      $('#modelWrap').innerHTML = `<iframe title="3D" allow="autoplay; fullscreen; xr-spatial-tracking" allowfullscreen loading="lazy"
        src="https://sketchfab.com/models/${encodeURIComponent(model.uid)}/embed?autostart=1&ui_theme=dark&ui_infos=0&ui_watermark=0&transparent=1"></iframe>`;
      if (model.author) $('#modelCredit').textContent = `3D: ${model.name} — ${model.author} (Sketchfab)`;
    }
  } catch { /* landing tetap tampil tanpa data live */ }
}

// ---------- Mulai ----------
$('#yr').textContent = new Date().getFullYear();
$('#menuBtn').addEventListener('click', () => $('#navLinks').classList.toggle('open'));
applyLang(lang);
syncThemeIcon();
hexField();
sectorSim();
// Hero berlatar video: peta heksagon 3D (yang hanya tampil di hero) tidak dimuat; video dijeda saat hero tak terlihat.
const heroVideo = $('#heroVideo');
if (heroVideo) {
  $('#hex3d')?.remove(); $('#hxCards')?.remove();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { heroVideo.removeAttribute('autoplay'); heroVideo.pause(); }
  else new IntersectionObserver(([e]) => { e.isIntersecting ? heroVideo.play().catch(() => {}) : heroVideo.pause(); }).observe($('#hero'));
} else try {
  const { initHexMap } = await import('/assets/js/hexmap3d.js');
  const labels = { levels: T[lang].levels, ...T[lang].hx };
  hex3d = await initHexMap({ canvas: $('#hex3d'), cards: $('#hxCards'), isDark, labels });
  window.__hex3d = true;
  addEventListener('scroll', () => { $('#hex3d').style.opacity = Math.max(0, 1 - scrollY / (innerHeight * 0.9)); }, { passive: true });
} catch (e) { console.warn('Peta 3D tidak tersedia, memakai latar 2D.', e); $('#hex3d').remove(); }
await live();
scrollFx();
intro();
