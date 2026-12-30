# Agnitra

**A Sector-Based Early Warning System for Underground Peat Fire Detection Using Multi-Depth Sensor Networks and Remote Laser Gas Sensing**

Web platform Agnitra: landing page, peta risiko publik, dashboard pemilik node, panel super admin dengan data historis, langganan & donasi, ATLAS AI, serta server pusat yang menerima data dari semua node dan mengirim status ke perangkat sirene di pemukiman.

## Live

**https://agnitra-id.web.app** (Firebase project `agnitra-id`, paket Spark gratis).

Arsitektur tanpa server dan tanpa Cloud Functions:

| Bagian | Layanan |
|---|---|
| Website | Firebase Hosting (`public/`) |
| Login | Firebase Authentication (Google + email/sandi) |
| Data | Firebase Realtime Database, diamankan `database.rules.json` |
| Logika "API" | `public/assets/js/backend.js` di browser (antarmuka sama dengan API Express lama) |
| Node sensor | Menulis langsung ke Realtime Database memakai akun perangkat (`firmware/`) |

### Deploy ulang

```bash
firebase deploy --only hosting,database            # website + security rules
node scripts/build-firebase-seed.js                # (opsional) buat ulang data demo
firebase database:set / data/firebase-seed.json    # PERINGATAN: menimpa SELURUH database
```

### Setelah deploy pertama (wajib, di Firebase Console → Authentication → Sign-in method)

1. Aktifkan **Google** dan **Email/Password**.
2. Masuk dengan Google sebagai **mersif.storage1@gmail.com**: akun ini otomatis menjadi **super admin** (diatur di `database.rules.json` dan `ADMIN_EMAILS` di `backend.js`; ubah keduanya untuk menambah admin).

### Perbedaan dibanding versi server

- **Pembayaran & tukar poin**: tercatat sebagai pesanan, lalu dikonfirmasi admin di panel Admin → Transaksi / Tukar poin.
- **Poin harian node publik**: tombol "Hitung poin harian" di Admin → Ringkasan.
- **ATLAS**: mode ringkasan otomatis dari data live. Memanggil Claude butuh server untuk menyimpan kunci API, jadi belum aktif.
- **Data demo** (`demo: true`) digeser ke waktu sekarang di browser agar tetap tampak live.
- **Node**: kredensial perangkat (email/sandi) dibuat dari dashboard saat klaim node atau "Kunci baru".

### Mode server lokal (opsional)

Folder `server/` berisi versi Express + SQLite yang lama (`npm run seed`, `npm start`). Halaman di `public/` kini memakai Firebase, jadi mode ini hanya untuk eksperimen.

## Halaman

| URL | Isi |
|---|---|
| `/` | Landing page imersif, **ID/EN**, **terang/gelap**, dengan hero **peta 3D Indonesia dari heksagon H3** (three.js) |
| `/map` | Halaman pengguna: peta OpenStreetMap + heksagon H3 multi-resolusi (res-5 → res-7 → res-9 sesuai zoom), cincin sektor tetangga, grid lahan gambut, peringatan aktif, riwayat node, lapor asap |
| `/login` | Google (Firebase Auth) atau email & kata sandi |
| `/dashboard` | Node saya (publik/privat, lokasi, kunci API, riwayat), sektor dipantau, perangkat pemukiman, poin |
| `/admin` | Super admin: ringkasan, **data historis semua node** (grafik, tabel, ekspor CSV), node, pengguna, peringatan, laporan, transaksi, iklan |
| `/about` | Tentang kami dan arsitektur |
| `/pricing` | Paket langganan, beli node / langganan software dapat node, poin, **donasi** |

## Jenis pengguna

1. **Masyarakat** (`public`): login Google, peta publik, lapor asap, poin. Paket Publik menampilkan iklan/pop-up.
2. **Pemilik node** (`owner`): otomatis saat membeli/klaim node. Mengelola node sendiri dan memilih **publik atau privat**.
3. **Super admin** (`superadmin`): akses semua data termasuk node privat dan riwayat lengkap.

Node privat: data mentahnya hanya terlihat oleh pemilik dan admin, tetapi status **Siaga/Awas** tetap menaikkan status sektor demi keselamatan publik. Aturan ini ada di `sectorSummary()` (server/services.js) dan bisa diubah.

## Paket langganan (server/plans.js)

| Paket | Harga | Target | Isi utama |
|---|---|---|---|
| Publik | Gratis | Masyarakat umum | Peta & status sektor, 1 sektor dipantau, riwayat 7 hari, **ada iklan**, tanpa ATLAS |
| Warga+ | Rp29.000/bln | Warga desa rawan, relawan MPA, jurnalis, peneliti mandiri | **Tanpa iklan**, **ATLAS** 40/hari, 10 sektor, riwayat 90 hari + CSV |
| Mitra Node | Rp149.000/bln/lokasi | Pemilik lahan, kelompok tani, BUMDes, kebun kecil | Kelola node, publik/privat, riwayat penuh node sendiri, ATLAS 150/hari, poin x2, sirene desa |
| Instansi | mulai Rp2,5 jt/bln | BPBD, Manggala Agni, perkebunan/HTI, universitas, asuransi | API & ekspor massal, riwayat tanpa batas, multi-pengguna, SLA |

Dua jalur perangkat: **Beli Node** (Rp4,75 jt, termasuk 3 bulan Mitra) atau **Langganan Software, Node Gratis** (Rp1,49 jt/tahun, node pinjam pakai + servis).

**Poin**: node publik online +10/hari (+20 untuk Mitra), laporan terverifikasi +25, kirim laporan +2, donasi 1/Rp1.000. Bisa ditukar dengan 1 bulan Warga+ (300), paket ATLAS (80), diskon Mitra 20% (600), voucher kalibrasi sensor (900), atau disalurkan ke regu MPA (100).

> Harga dan poin adalah usulan awal. Ubah di `server/plans.js`; halaman harga otomatis mengikuti.

## Server pusat & perangkat (mode server lokal)

- **Ingest node**: `POST /api/ingest` dengan header `X-Node-Id` dan `X-Node-Key`, body `{ readings: [ { ts?, t_surface, t_30, t_60, t_100, soil_moisture, water_table, co_ppm, ch4_ppm, battery } ] }` (maksimal 2000 per kiriman, untuk buffer offline).
- **Perangkat pemukiman**: `GET /api/gateway/warning?format=text` dengan `X-Gateway-Id` / `X-Gateway-Key` mengembalikan `LEVEL=2;STATUS=Siaga;N=1`.
- Contoh firmware ESP32: `firmware/agnitra_node`, `firmware/agnitra_gateway`.
- Pembaruan real time ke browser lewat SSE (`/api/stream`).

## Skor risiko (server/risk.js)

Skor 0–100 dari suhu lapisan dalam, gradien terbalik (dalam lebih panas dari permukaan), CO & CH₄ (laser), dan kekeringan (kelembapan, muka air). Hasilnya: Normal < 22 ≤ Waspada < 45 ≤ Siaga < 70 ≤ Awas. Bobot dan ambang ini **belum dikalibrasi lapangan**.

## Konsep sektor heksagon (H3)

- **res-9** (±0,1 km²): posisi node.
- **res-7** (±5 km²): **sektor peringatan**. Status sektor = status tertinggi dari node di dalamnya.
- **res-5** (±252 km²): agregat regional untuk peta yang diperkecil dan hero 3D landing.
- Sektor tetangga (`gridDisk(sektor, 1)`) ikut ditandai; perangkat sirene memantau `gridDisk(sektor, k)`.

Grid heksagon daratan Indonesia (`server/data/indonesia-h3-r5.json`, 6.965 sel, 1.158 di area gambut) dibuat dari Natural Earth 1:50m dengan `node scripts/build-hexmap.js countries-50m.json` (file sumber: `https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json`). Batas area gambut di skrip itu masih **perkiraan kasar untuk visual**; ganti dengan peta KHG resmi (BRGM/KLHK) bila tersedia.

## Integrasi

- **Firebase Auth** (login Google): aktifkan provider *Google* di Firebase Console → Authentication. Tambahkan domain produksi di *Authorized domains* (`localhost` sudah otomatis).
- **ATLAS AI**: isi `ANTHROPIC_API_KEY`. Tanpa kunci, ATLAS memberi ringkasan otomatis.
- **Sketchfab**: model 3D di landing. Default "Layers Of Soil" (`83bbff61…`). Ganti lewat `SKETCHFAB_MODEL_UID`, atau `SKETCHFAB_MODEL_UID=search` untuk mencari berdasarkan `SKETCHFAB_QUERY`.
- **Pembayaran**: mode `sandbox` mensimulasikan pembayaran. Untuk produksi, ganti `/api/checkout/:id/confirm` dengan webhook Midtrans/Xendit yang diverifikasi tanda tangannya.

## Menuju big data

SQLite (WAL) cukup untuk prototipe (±20 ribu bacaan per 30 node per 2 minggu). Untuk ribuan node, pindahkan tabel `readings` ke PostgreSQL + TimescaleDB atau ClickHouse. Skema dan query agregasi (`queryHistory`) sudah berbentuk time-series sehingga migrasinya langsung.
