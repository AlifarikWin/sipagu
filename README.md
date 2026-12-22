# SIPAGU — Sistem Informasi Pemantauan Aktivitas Gudang

Aplikasi web untuk mencatat aktivitas gudang (penerimaan, penempatan, pengambilan, pengiriman, mutasi lokasi, dan stock opname) melalui pemindaian barcode dengan kamera ponsel. Setiap aktivitas disiarkan secara real-time ke dashboard supervisor dan manajer, lengkap dengan peringatan otomatis, verifikasi dokumen, KPI, dan laporan PDF/Excel.

Proyek Sistem Informasi — Alifarik Win Labibah (312310340), kelas I233E, Teknik Informatika, Universitas Pelita Bangsa.

> Seluruh data pada proyek ini adalah **data simulasi**. PT XYZ adalah studi kasus simulasi.

## Prasyarat

- Node.js 20 atau lebih baru (`node -v`)
- MySQL 8 atau MariaDB 10.4+ (misalnya modul MySQL pada XAMPP)
- Chrome, Edge, atau Firefox terbaru
- Ponsel berkamera pada jaringan yang sama (untuk operator; opsional, kode dapat diketik)

## Instalasi dan menjalankan

1. Buka terminal pada folder proyek, lalu pasang dependensi:
   ```bash
   npm install
   ```
2. Buat berkas pengaturan:
   - Windows (PowerShell): `Copy-Item server\.env.example server\.env`
   - macOS/Linux: `cp server/.env.example server/.env`
3. Buat kunci acak, lalu tempel hasilnya sebagai nilai `JWT_SECRET` di `server/.env`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Sesuaikan `DB_USER` dan `DB_PASSWORD` bila akun MySQL Anda bukan `root` tanpa kata sandi.
4. Nyalakan MySQL, lalu buat basis data. Pilih salah satu:
   ```bash
   npm run db:demo   # data master + riwayat simulasi 14 hari (MENGHAPUS data sebelumnya)
   npm run db:init   # data master saja
   ```
5. Bangun antarmuka dan jalankan:
   ```bash
   npm run build
   npm start
   ```
6. Buka `http://localhost:3000`. Dari ponsel, buka alamat `https://<IP-laptop>:3443` yang tampil di terminal dan setujui peringatan sertifikat satu kali.

## Akun uji

| Peran | Nama pengguna | Kata sandi |
|---|---|---|
| Supervisor Gudang | `supervisor` | `Supervisor123` |
| Manajer Operasional | `manajer` | `Manajer123` |
| Operator Gudang | `operator1`, `operator2` | `Operator123` |

Akun ini hanya untuk data simulasi. Ganti kata sandinya bila sistem dipakai di luar pengujian.

## Pengujian

Lihat [PENGUJIAN.md](PENGUJIAN.md). Ringkasnya: `npm test`, `npm run uji:fungsional`, `npm run uji:kesesuaian`, `npm run uji:latensi`, dan `npm run uji:pembanding`.

## Struktur folder

```
client/src/        antarmuka React (pages, components, context, lib)
server/src/        REST API, logika bisnis, WebSocket
server/db/         schema.sql, data awal (init.js), data simulasi (demo.js)
server/test/       uji integrasi
uji/               uji fungsional, kesesuaian, pembanding, dan hasilnya
PANDUAN.md         panduan pengguna per peran dan pemecahan masalah
```

## Pustaka perangkat lunak

| Pustaka | Kegunaan | Lisensi |
|---|---|---|
| Express.js, Socket.IO, mysql2, zod, jsonwebtoken, bcryptjs, helmet, express-rate-limit | Server, WebSocket, basis data, validasi, keamanan | MIT |
| cookie, cookie-parser, selfsigned | Cookie sesi dan sertifikat lokal | MIT |
| dotenv | Konfigurasi | BSD-2-Clause |
| PDFKit, ExcelJS | Laporan PDF dan Excel | MIT |
| React, React Router, Vite, Tailwind CSS, JsBarcode | Antarmuka dan label barcode | MIT |
| lucide-react | Ikon | ISC |
| html5-qrcode | Pemindaian dengan kamera | Apache-2.0 |
| playwright-core, concurrently | Pengujian dan pengembangan | Apache-2.0, MIT |

## Alat bantu AI

Kode, skrip uji, dan dokumentasi disusun dengan bantuan Claude (Anthropic). Rinciannya ada pada subbab 3.8 laporan akhir.
