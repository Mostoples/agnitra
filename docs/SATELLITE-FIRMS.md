# Integrasi hotspot satelit NASA FIRMS

Agnitra menampilkan hotspot satelit (titik panas aktif) di peta sektor sebagai lapisan pelengkap untuk node. Satelit hanya menangkap panas yang sampai ke permukaan. Bara gambut di bawah tanah baru terdeteksi oleh node, dan perbedaan inilah yang ditonjolkan di peta.

## Sumber data
- NASA FIRMS, file CSV publik wilayah Asia Tenggara untuk 24 jam terakhir. Tidak perlu kunci API.
  - VIIRS NOAA-20, VIIRS NOAA-21, VIIRS Suomi-NPP (375 m), MODIS (1 km).
  - NASA memperbarui file kira-kira tiap jam. Satelit melintas ±4 kali sehari, dan data muncul ±3 jam setelah satelit lewat. Data ini bukan realtime.
- Kunci FIRMS (MAP_KEY) tersimpan di `secrets/firms-map-key.txt`, tetapi belum dipakai. API area dengan kunci memberi data yang sama dengan file publik (uji 16-11: NOAA-20 508 vs 509 titik), dan endpoint per negara menjawab "Invalid API call". Kunci berguna nanti untuk rentang hingga 10 hari.
- Per 16-11-2026 file Suomi-NPP berhenti diperbarui sejak 12-11. Skrip tetap berjalan dengan sumber lain.

## Alur
1. `scripts/ingest-firms.js` mengambil keempat file, lalu membuang titik di luar daratan Indonesia (grid `public/assets/data/indonesia-h3-r5.json`). Titik di lahan gambut ditandai, dan tiap titik dipetakan ke sektor H3 res-7 (sama dengan sektor node). Hasilnya ditulis ke Realtime Database `/sat/firms`.
2. `database.rules.json`: `/sat` dapat dibaca publik, sedangkan penulisan hanya lewat kunci admin (skrip).
3. `public/assets/js/backend.js` rute `GET /map/satellite`: menggabungkan hotspot dengan status node per sektor.
   - `confirmed`: ada hotspot satelit, dan node di sektor itu berstatus Siaga/Awas.
   - `node_normal`: ada hotspot satelit, tetapi node di sektor itu normal (api permukaan, atau di luar jangkauan probe).
   - `no_node`: ada hotspot satelit di sektor tanpa node.
   - `node_only`: node Siaga/Awas tanpa hotspot satelit dalam 24 jam, yaitu deteksi dini bara bawah tanah (garis biru putus-putus).
4. `public/map.html`: layer "Hotspot satelit (NASA FIRMS, 24 jam)". Ukuran titik mengikuti FRP, tepi cokelat tebal menandai lahan gambut, dan popup berisi satelit, waktu, FRP, keyakinan, serta status gabungan.

## Menjalankan
- Uji tanpa menulis: `npm run firms:dry`. Uji 16-11-2026: 1.071 hotspot di Indonesia, 112 di lahan gambut, 580 sektor.
- Tulis ke Firebase: `npm run firms`. Perintah ini butuh `secrets/firebase-service-account.json`. Cara membuatnya: Firebase Console → Project settings → Service accounts → Generate new private key (https://console.firebase.google.com/project/agnitra-id/settings/serviceaccounts/adminsdk). Folder `secrets/` diabaikan git; jangan dibagikan.
- Otomatis tiap 30 menit di laptop ini (Windows Task Scheduler):
  `schtasks /Create /TN "Agnitra FIRMS" /SC MINUTE /MO 30 /TR "C:\Users\mosto\Desktop\agnitra\scripts\ingest-firms.cmd" /F`
  Log ada di `data/firms-ingest.log`. Data hanya diperbarui selama laptop menyala. Untuk pembaruan 24/7, pindahkan ke GitHub Actions (cron) atau Cloud Functions terjadwal (perlu paket Blaze).
- Agar tampil di situs live: `firebase deploy --only hosting,database`.

## Batasan
- Penyaringan memakai sel res-5 (±252 km²), sehingga beberapa titik tepat di perbatasan Malaysia / Timor-Leste / PNG bisa ikut terhitung.
- Hotspot satelit bisa berasal dari pembakaran lahan, suar gas, atau industri. Status `confirmed` hanya muncul bila node juga Siaga/Awas.

## Status
- 16-11-2026: hosting + aturan database sudah di-deploy (`map.html` dan `backend.js` baru). `/sat` terbukti dapat dibaca publik dan penulisan publik ditolak. Layer menampilkan "Data satelit belum tersedia" sampai `npm run firms` dijalankan dengan kunci service account.
