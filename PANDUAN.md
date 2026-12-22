# Panduan SIPAGU — Instalasi, Penggunaan, dan Demo

SIPAGU (Sistem Informasi Pemantauan Aktivitas Gudang) adalah aplikasi *web* untuk mencatat aktivitas gudang melalui pemindaian *barcode* dengan kamera ponsel. Aktivitas yang tercatat langsung tampil di *dashboard* supervisor dan manajer secara *real-time*. Panduan ini berlaku untuk versi final, yang mencakup seluruh kebutuhan fungsional KF-01 s.d. KF-15.

Dokumen pendamping:

- **[PENGUJIAN.md](PENGUJIAN.md)**: kasus uji KF-01 s.d. KF-15 dan prosedur pengukuran latensi (KNF-01).

---

## 1. Perangkat yang dibutuhkan

| Perangkat lunak | Versi | Keterangan |
|---|---|---|
| Node.js | 20 atau 22 (LTS) | Periksa dengan `node -v`. |
| XAMPP | Terbaru | Cukup modul **MySQL** (MariaDB). MySQL 8 juga dapat dipakai. Apache tidak diperlukan. |
| Peramban | Chrome, Edge, atau Firefox terbaru | Untuk laptop dan ponsel (KNF-06). |
| Ponsel berkamera | Android atau iOS | Untuk peran operator. Harus terhubung ke jaringan yang sama dengan laptop. |

## 2. Instalasi (sekali saja)

1. Ekstrak `berkas proyek`, misalnya ke `D:\Proyek\sipagu`, lalu buka foldernya di VS Code dan buka Terminal (**Terminal → New Terminal**).
2. Pasang dependensi:
   ```bash
   npm install
   ```
3. Buat berkas pengaturan server:
   - Windows (PowerShell): `Copy-Item server\.env.example server\.env`
   - macOS/Linux: `cp server/.env.example server/.env`

   Jika Anda sudah punya `server\.env` dari tahap sebelumnya, cukup salin berkas tersebut. Pengaturan baru yang tidak tercantum di sana otomatis memakai nilai bawaan.
4. Isi `JWT_SECRET` di `server/.env` dengan teks acak. Cara membuatnya:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
5. Nyalakan **MySQL** dari XAMPP Control Panel.
6. Siapkan basis data. Pilih salah satu:

   | Perintah | Hasil |
   |---|---|
   | `npm run db:init` | Tabel dan data master saja (12 barang, 20 lokasi, 4 akun), tanpa aktivitas. Basis data dari tahap sebelumnya tetap dipakai dan kolom barunya ditambahkan otomatis. |
   | `npm run db:demo` | **Menghapus semua data**, lalu membuat riwayat operasional 14 hari terakhir (±450 aktivitas, ±70 dokumen, peringatan, dan koreksi). Cocok untuk demo, karena grafik, KPI, dan laporan langsung berisi. |
   | `npm run db:init -- --reset` | **Menghapus semua data**, lalu kembali ke data master saja. |

## 3. Menjalankan aplikasi

| Kebutuhan | Perintah | Alamat |
|---|---|---|
| Sehari-hari di laptop | `npm run dev` | `http://localhost:5173` |
| Demo dan akses dari ponsel | `npm run build` (sekali setiap ada perubahan kode), lalu `npm start` | Laptop: `http://localhost:3000`. Ponsel: alamat `https://…:3443` yang tampil di terminal. |

Hentikan aplikasi dengan `Ctrl + C`. Data tetap tersimpan di MySQL.

**Akses dari ponsel.** Kamera pada peramban hanya dapat dipakai lewat HTTPS. Karena itu, `npm start` juga membuka HTTPS di port 3443 dengan sertifikat yang dibuat otomatis.

1. Sambungkan ponsel ke Wi-Fi yang sama dengan laptop. Wi-Fi kampus sering memblokir koneksi antarperangkat; jika halaman tidak terbuka, gunakan *hotspot* ponsel.
2. Buka alamat `https://…:3443` yang tampil di terminal. Pada peringatan sertifikat, ketuk **Lanjutan**, lalu **Lanjutkan ke … (tidak aman)**. Langkah ini cukup sekali.
3. Pada Windows, izinkan Node.js untuk jaringan **Private** saat dialog *firewall* muncul.

> Agar peringatan sertifikat tidak muncul sama sekali, Anda dapat memakai [mkcert](https://github.com/FiloSottile/mkcert), sesuai rancangan pada Subbab 3.7:
> `mkcert -cert-file server/certs/cert.pem -key-file server/certs/key.pem localhost 127.0.0.1 <IP-laptop>`.
> Sertifikat itu dipakai otomatis jika ada. Ponsel tetap perlu memasang *root CA* mkcert.

## 4. Akun awal

| Peran | Nama pengguna | Kata sandi | Tampilan |
|---|---|---|---|
| Supervisor Gudang | `supervisor` | `Supervisor123` | Komputer |
| Manajer Operasional | `manajer` | `Manajer123` | Komputer |
| Operator Gudang | `operator1`, `operator2` | `Operator123` | Ponsel |

## 5. Fitur per peran

**Operator Gudang (ponsel)**
- **Beranda**: enam jenis aktivitas, yaitu penerimaan, penempatan, pengambilan, pengiriman, mutasi lokasi, dan *stock opname*.
- **Alur pencatatan**: pilih dokumen bila diperlukan, pindai *barcode* barang atau lokasi (bisa juga **Ketik kode**), isi jumlah, lalu **Kirim**.
- ***Stock opname* tanpa melihat stok sistem** (*blind count*): operator hanya memasukkan hasil hitung, dan selisihnya dihitung sistem.
- **Riwayat**: menampilkan aktivitas milik operator sendiri.

**Supervisor Gudang (komputer)**

| Menu | Isi |
|---|---|
| ***Dashboard*** (Gambar 3.8) | Lima kartu: aktivitas hari ini, *throughput* 60 menit terakhir, *dock-to-stock*, akurasi *picking*, dan peringatan aktif. Di bawahnya ada umpan aktivitas *real-time*, panel peringatan, grafik *throughput* per jam, dan status zona termasuk DOCK-IN/DOCK-OUT. |
| **Aktivitas** | Jejak audit dengan filter barang, lokasi, jenis, operator, dan tanggal. Tombol **Koreksi** membuat aktivitas penyesuaian yang membalik aktivitas yang salah tanpa mengubah catatan asalnya (KNF-04). |
| **Stok Barang** | Stok per barang dan per lokasi, dengan filter zona dan status "di bawah minimum". |
| **Peringatan** (Gambar 3.11) | Daftar peringatan, rincian, riwayat aktivitas terkait 7 hari, **catatan penanganan**, dan tombol **Tandai selesai**. Di sini juga tampil daftar dokumen yang menunggu verifikasi. Jumlah peringatan aktif tampil sebagai lencana merah di menu. |
| **Dokumen** | Daftar surat jalan dan pesanan. Dokumen berstatus **Menunggu verifikasi** dibuka, diperiksa, lalu diverifikasi. |
| **Data Master** | Barang, kategori, dan lokasi, termasuk cetak label Code 128. |
| **Pengguna** | Kelola akun dan peran. |
| **Uji latensi** | Alat ukur KNF-01 (lihat PENGUJIAN.md). |

**Manajer Operasional (komputer)**
- ***Dashboard***, Aktivitas, Stok Barang, dan Dokumen untuk dipantau saja (tidak dapat mengubah).
- **Peringatan**: hanya peringatan selisih *stock opname*, sesuai kolom Penerima pada Tabel 2.12. Peringatan ini tidak dapat ditindaklanjuti oleh manajer.
- **Laporan dan KPI** (Gambar 3.14):
  - periode hari ini, 7 hari, 30 hari, bulan ini, atau tanggal pilihan, dengan filter jenis aktivitas;
  - empat KPI (Tabel 2.11), grafik tren harian, rekap per hari, ringkasan peringatan, dan rekap per pencatat;
  - **Unduh PDF** dan **Unduh Excel**.

## 6. Aturan peringatan (Tabel 2.12)

| Peringatan | Pemicu | Tingkat | Penerima |
|---|---|---|---|
| Stok minimum | Total stok barang di seluruh rak (tanpa DOCK-IN/DOCK-OUT) lebih kecil dari stok minimum barang. Dievaluasi setiap aktivitas yang mengubah stok rak. | Sedang; tinggi bila stok rak habis | Supervisor |
| Penempatan terlambat | Barang berada di DOCK-IN lebih lama dari `PENEMPATAN_BATAS_MENIT` (bawaan 60 menit). Diperiksa otomatis setiap `PERINGATAN_INTERVAL_DETIK` (bawaan 60 detik). | Sedang | Supervisor |
| Selisih *stock opname* | Hasil hitung fisik berbeda dengan stok sistem. | Tinggi | Supervisor dan Manajer |

Selama sebuah peringatan belum ditangani, kondisi yang sama untuk barang yang sama tidak memunculkan peringatan ganda. Nilai ambang batas dapat diubah di `server/.env` sesuai kebijakan gudang, lalu server dijalankan ulang.

**Target KPI.** Subbab 2.5 menyebutkan bahwa target ditetapkan bersama pihak gudang. Karena itu nilainya dikosongkan secara bawaan. Setelah target disepakati, isi `TARGET_THROUGHPUT_PER_JAM`, `TARGET_DOCK_TO_STOCK_MENIT`, `TARGET_AKURASI_PICKING`, dan `TARGET_AKURASI_PERSEDIAAN` di `server/.env`. Kartu KPI kemudian menampilkan status tercapai atau belum.

## 7. Skenario demo (±10 menit)

Persiapan: jalankan `npm run db:demo`, isi `PENEMPATAN_BATAS_MENIT=2` dan `PERINGATAN_INTERVAL_DETIK=15` di `server/.env` agar peringatan penempatan terlambat muncul cepat, lalu jalankan `npm run build` dan `npm start`. Setelah demo, kembalikan kedua nilai tersebut. Buka tiga jendela berikut:
- laptop: `supervisor`;
- laptop (jendela *incognito*): `manajer`;
- ponsel: `operator1`.

1. **Manajer → Laporan dan KPI**, pilih **7 hari terakhir**. Tunjukkan KPI, tren, dan rekap, lalu **Unduh PDF**.
2. **Operator → Penerimaan Barang**: buat dokumen `SJ-DEMO-01`, pindai label barang, isi jumlah, lalu **Kirim**. Baris baru langsung muncul di umpan *dashboard* supervisor tanpa memuat ulang.
3. Tunggu sekitar 2–3 menit tanpa melakukan penempatan. Peringatan **Penempatan terlambat** muncul di panel supervisor beserta lencana merah di menu.
4. **Operator → Penempatan** barang tersebut ke rak. Di halaman **Peringatan**, supervisor menulis catatan penanganan lalu menekan **Tandai selesai**.
5. **Operator → Stock Opname**: pindai rak dan barang, lalu isi jumlah yang berbeda dari stok. Peringatan **Selisih stock opname** muncul di layar supervisor **dan** manajer.
6. **Operator → Pengambilan** melebihi stok rak. Tombol **Kirim** tidak aktif dan sistem menampilkan "jumlah melebihi stok".
7. **Supervisor → Aktivitas**: tekan **Koreksi** pada salah satu pengambilan. Stok kembali, sedangkan catatan asal tetap ada dan bertanda "dikoreksi".
8. Operator menekan **Selesai** pada dokumen. **Supervisor → Dokumen → Menunggu verifikasi → Periksa → Verifikasi dokumen**.
9. **Supervisor → Uji latensi** dibiarkan terbuka selama langkah 2–8 untuk menunjukkan latensi setiap *event*.

## 8. Uji otomatis

```bash
npm test
```

Hasil yang diharapkan: **38 tes lulus**. Tes memakai tiga basis data terpisah (`sipagu_test`, `sipagu_test_aktivitas`, `sipagu_test_tahap3`), sehingga data utama tidak terganggu. MySQL harus menyala saat tes dijalankan.

## 9. Masalah yang sering terjadi

| Gejala | Solusi |
|---|---|
| `ECONNREFUSED` | MySQL di XAMPP belum menyala. |
| `ER_ACCESS_DENIED…` | Periksa `DB_USER` dan `DB_PASSWORD` di `server/.env`. |
| Port 3000, 3443, atau 5173 sudah dipakai | Tutup terminal lain yang masih menjalankan SIPAGU, atau ubah `PORT`/`HTTPS_PORT`. |
| `localhost:3000` hanya menampilkan teks | Jalankan `npm run build` terlebih dahulu. |
| Ponsel tidak dapat membuka alamat HTTPS | Pastikan jaringannya sama, izinkan Node.js di *firewall*, atau gunakan *hotspot* ponsel. |
| Kamera tidak muncul | Halaman dibuka lewat `http://`. Gunakan `https://…:3443`, dan izinkan kamera di pengaturan situs Chrome. |
| Jam aktivitas tidak sesuai | Pastikan jam dan zona waktu laptop benar. Server menyamakan zona waktu MySQL dengan laptop secara otomatis. |
| *Dashboard* tidak berubah otomatis | Periksa indikator **Terhubung**. Setelah koneksi pulih, data yang terlewat dimuat ulang otomatis (KNF-07). |
| Unduhan laporan kosong atau gagal | Pastikan masuk sebagai **manajer**. Laporan hanya tersedia untuk manajer sesuai Tabel 2.13. |
