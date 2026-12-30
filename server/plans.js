// Satu sumber kebenaran untuk level langganan, poin, dan ambang risiko.
// Frontend membaca ini lewat GET /api/config sehingga halaman harga selalu sinkron.

export const PLANS = {
  free: {
    name: 'Publik',
    price: 0,
    period: 'selamanya',
    audience: 'Masyarakat umum: warga sekitar lahan gambut, pelajar, siapa pun yang ingin tahu kondisi sektor di sekitarnya.',
    features: [
      'Peta risiko sektor H3 dari semua node publik',
      'Status Normal / Waspada / Siaga / Awas secara real time',
      'Pantau 1 sektor favorit',
      'Lapor asap/titik api dan dapatkan poin',
      'Riwayat publik 7 hari',
    ],
    limits: ['Ada iklan dan pop-up', 'Tanpa ATLAS AI'],
    ads: true, atlasPerDay: 0, historyDays: 7, watchCells: 1, export: false,
  },
  warga_plus: {
    name: 'Warga+',
    price: 29000,
    period: '/bulan',
    audience: 'Warga di desa rawan karhutla, relawan Masyarakat Peduli Api (MPA), jurnalis, dan peneliti mandiri.',
    features: [
      'Semua fitur Publik',
      'Tanpa iklan dan pop-up',
      'ATLAS AI interaktif (40 pertanyaan/hari)',
      'Pantau hingga 10 sektor',
      'Riwayat publik 90 hari dan unduh CSV',
    ],
    limits: [],
    ads: false, atlasPerDay: 40, historyDays: 90, watchCells: 10, export: true,
  },
  mitra: {
    name: 'Mitra Node',
    price: 149000,
    period: '/bulan per lokasi',
    audience: 'Pemilik lahan, kelompok tani, BUMDes, dan perkebunan kecil yang memasang node Agnitra sendiri.',
    features: [
      'Semua fitur Warga+',
      'Kelola node sendiri: publik atau privat',
      'Riwayat penuh untuk node milik sendiri',
      'ATLAS AI 150 pertanyaan/hari, termasuk analisis node',
      'Poin x2 untuk setiap node yang dibuat publik',
      'Pasang perangkat peringatan di pemukiman terdekat',
    ],
    limits: [],
    ads: false, atlasPerDay: 150, historyDays: 3650, watchCells: 50, export: true,
  },
  instansi: {
    name: 'Instansi',
    price: 2500000,
    period: '/bulan, mulai dari',
    audience: 'BPBD, Manggala Agni, perusahaan perkebunan/HTI (kepatuhan), universitas, dan asuransi pertanian.',
    features: [
      'Semua fitur Mitra Node',
      'API data dan ekspor massal (big data)',
      'Akses riwayat tanpa batas seluruh node publik',
      'Multi-pengguna dan dashboard regional',
      'Integrasi sirene/gateway pemukiman skala kabupaten',
      'SLA dan dukungan teknis prioritas',
    ],
    limits: [],
    ads: false, atlasPerDay: 1000, historyDays: 36500, watchCells: 500, export: true,
  },
};

// Dua jalur kepemilikan perangkat
export const OFFERS = [
  {
    id: 'buy_node',
    title: 'Beli Node',
    price: 4750000,
    note: 'sekali bayar',
    desc: 'Perangkat menjadi milik Anda. Sudah termasuk 3 bulan Mitra Node, setelah itu bisa lanjut berlangganan atau turun ke Publik (data tetap mengalir).',
  },
  {
    id: 'software_bundle',
    title: 'Langganan Software, Node Gratis',
    price: 1490000,
    note: 'per tahun per lokasi',
    desc: 'Bayar Mitra Node tahunan dan dapatkan node pinjam pakai, termasuk pemasangan, kalibrasi tahunan, dan penggantian jika rusak.',
  },
];

export const POINTS = {
  earn: [
    { key: 'public_node_day', points: 10, label: 'Per hari untuk setiap node publik yang online (x2 untuk Mitra Node)' },
    { key: 'report_verified', points: 25, label: 'Laporan asap/titik api yang terverifikasi' },
    { key: 'report_submitted', points: 2, label: 'Mengirim laporan lapangan' },
    { key: 'donation', points: 1, label: 'Per Rp1.000 donasi' },
    { key: 'first_login', points: 20, label: 'Bergabung pertama kali' },
  ],
  redeem: [
    { key: 'warga_plus_month', cost: 300, label: '1 bulan Warga+ (tanpa iklan dan ATLAS)' },
    { key: 'atlas_pack', cost: 80, label: '+50 pertanyaan ATLAS (berlaku hari ini)' },
    { key: 'mitra_discount', cost: 600, label: 'Diskon 20% perpanjangan Mitra Node' },
    { key: 'calibration_voucher', cost: 900, label: 'Voucher kalibrasi/servis sensor' },
    { key: 'donate_mpa', cost: 100, label: 'Salurkan Rp10.000 ke regu Masyarakat Peduli Api' },
  ],
};

export const RISK_LEVELS = [
  { level: 0, name: 'Normal',  color: '#2f9e6b', action: 'Kondisi aman. Pemantauan rutin.' },
  { level: 1, name: 'Waspada', color: '#e6b422', action: 'Ada anomali. Cek lapangan dalam 24 jam.' },
  { level: 2, name: 'Siaga',   color: '#f07a1a', action: 'Indikasi bara bawah tanah. Siapkan regu dan sumber air.' },
  { level: 3, name: 'Awas',    color: '#d62f2f', action: 'Kebakaran gambut sangat mungkin terjadi. Evakuasi dan pemadaman segera.' },
];

export function planOf(user) {
  if (!user) return PLANS.free;
  if (user.role === 'superadmin') return { ...PLANS.instansi, ads: false };
  const active = !user.plan_until || new Date(user.plan_until) > new Date();
  return PLANS[active ? user.plan : 'free'] || PLANS.free;
}
