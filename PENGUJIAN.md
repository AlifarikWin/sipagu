# Pengujian SIPAGU

Seluruh pengujian memakai basis data terpisah, kecuali latensi dan pembanding yang menambah data pada basis data utama. MySQL harus menyala.

| Perintah | Isi |
|---|---|
| `npm test` | 38 uji integrasi API dan WebSocket |
| `npm run uji:fungsional` | 38 kasus uji melalui antarmuka (memerlukan Google Chrome dan hasil `npm run build`; ±2 menit) |
| `npm run uji:kesesuaian` | Stok, KPI, peringatan, hak akses, dan pencatatan serentak dibandingkan dengan perhitungan manual |
| `npm run uji:latensi` | Latensi 100 aktivitas (server harus berjalan; jalankan `npm run db:demo` lebih dahulu) |
| `npm run uji:pembanding` | WebSocket dibandingkan dengan polling 2 dan 5 detik (server harus berjalan) |
| `https://<IP-laptop>:3443/uji-ponsel.html` | Latensi 100 aktivitas dari ponsel melalui Wi-Fi (masuk sebagai operator, lalu tekan **Mulai uji**) |

Hasil tersimpan di folder `hasil-uji/`. Hasil 22 Desember 2026 yang dipakai pada laporan disimpan di `uji/hasil-2026-12-22/`: `putaran-1` memakai kode sebelum perbaikan dan `putaran-2` sesudahnya.

## Kasus uji fungsional

Langkah berikut juga dapat dijalankan secara manual, berurutan, mulai dari `npm run db:init -- --reset`. Untuk U-26, isi `PENEMPATAN_BATAS_MENIT=1` dan `PERINGATAN_INTERVAL_DETIK=10` pada `server/.env`.

| Kode | Kebutuhan | Langkah dan masukan | Hasil yang diharapkan |
|---|---|---|---|
| U-01 | KF-01 | Login sebagai supervisor, manajer, dan operator1 dengan kata sandi benar. | Setiap peran masuk ke halaman sesuai perannya. |
| U-02 | KF-01 | Login supervisor dengan kata sandi salah123. | Akses ditolak dan pesan kesalahan tampil. |
| U-03 | KF-01 | Manajer membuka alamat /pengguna secara langsung dan memanggil API pengguna. | Halaman dan API menolak akses. |
| U-04 | KF-02 | Supervisor menambah barang Kopi Bubuk 165 g dengan data lengkap. | Barang tersimpan dengan kode berikutnya. |
| U-05 | KF-02 | Supervisor menambah barang dengan kode BRG-0001 yang sudah ada dan stok minimum -1. | Kedua masukan ditolak dengan pesan yang jelas. |
| U-06 | KF-02 | Supervisor memilih BRG-0001 lalu menekan Cetak label. | Label Code 128 tampil dengan kode yang benar. |
| U-07 | KF-02 | Supervisor mencoba menghapus lokasi DOCK-IN melalui antarmuka dan API. | Lokasi sistem tidak dapat dihapus. |
| U-08 | KF-03 | Supervisor membuat akun operator.uji, lalu akun itu dipakai login. Setelah itu akun dinonaktifkan. | Akun dapat dipakai, lalu tidak dapat login setelah nonaktif. |
| U-09 | KF-03 | Supervisor membuat akun dengan kata sandi 7 karakter (1234567). | Akun ditolak dengan pesan panjang minimum. |
| U-10 | KF-04 | Operator mengarahkan kamera ke label BRG-0001 hasil U-06 (kamera tiruan peramban). | Kode terbaca dan nama barang terisi otomatis. |
| U-11 | KF-04 | Operator memasukkan kode BRG-9999 yang tidak terdaftar. | Kode ditolak dan kolom barang tetap kosong. |
| U-12 | KF-05 | Operator mencatat penerimaan 60 BRG-0001 pada dokumen SJ-UJI-01. | Aktivitas tersimpan dan stok DOCK-IN menjadi 60. |
| U-13 | KF-05 | Operator membuat dokumen penerimaan baru dengan nomor SJ-UJI-01 yang sudah dipakai. | Dokumen ditolak. |
| U-14 | KF-06 | Operator menempatkan 60 BRG-0001 dari DOCK-IN ke rak A-01-1. | Stok DOCK-IN 0 dan stok A-01-1 menjadi 60. |
| U-15 | KF-06 | Operator menerima 50 BRG-0002, lalu menempatkan 50 unit ke A-01-1 (terisi 60 dari kapasitas 100). | Ditolak karena kapasitas tidak cukup; stok tidak berubah. |
| U-16 | KF-07 | Operator mengambil 15 BRG-0001 dari A-01-1, lalu mengirimkannya dengan dokumen SO-UJI-01. | Stok A-01-1 menjadi 45 dan DOCK-OUT kembali 0. |
| U-17 | KF-07 | Operator mengambil 46 BRG-0001 dari A-01-1 (stok 45) melalui antarmuka dan API. | Ditolak; stok tidak berubah. |
| U-18 | KF-08 | Operator memindahkan 10 BRG-0001 dari A-01-1 ke B-01-1. | Stok A-01-1 menjadi 35 dan B-01-1 menjadi 10. |
| U-19 | KF-08 | Operator memilih rak asal dan rak tujuan yang sama (A-01-1). | Ditolak dengan pesan kesalahan. |
| U-20 | KF-09 | Operator melakukan stock opname B-01-1: hasil hitung 10 (sama dengan sistem), lalu A-01-1: hasil hitung 33 (sistem 35). | Tanpa selisih pada B-01-1; selisih -2 pada A-01-1 dan stok disesuaikan. |
| U-21 | KF-09 | Operator memindai DOCK-IN sebagai lokasi stock opname. | Ditolak karena bukan rak penyimpanan. |
| U-22 | KF-10 | Dashboard supervisor dibiarkan terbuka, lalu operator menerima 7 BRG-0003. | Aktivitas tampil di umpan tanpa memuat ulang halaman. |
| U-23 | KF-10 | Lima permintaan pengambilan 8 BRG-0001 dari A-01-1 (stok 33) dikirim bersamaan melalui API. | Hanya empat yang diterima dan stok tidak negatif. |
| U-24 | KF-11 | Memeriksa peringatan setelah selisih stock opname (U-20). | Peringatan selisih diterima supervisor dan manajer. |
| U-25 | KF-11 | Stok rak BRG-0001 turun ke 11 (minimum 20) melalui empat pengambilan pada U-23. | Satu peringatan stok minimum muncul, tidak berulang. |
| U-26 | KF-11 | BRG-0002 dibiarkan di DOCK-IN melewati ambang uji 1 menit. | Peringatan penempatan terlambat muncul otomatis. |
| U-27 | KF-11 | Supervisor menekan Tandai selesai tanpa catatan, lalu mengulang dengan catatan penanganan. | Tanpa catatan ditolak; dengan catatan berstatus selesai. |
| U-28 | KF-12 | Supervisor memverifikasi SJ-UJI-01 yang masih diproses, lalu setelah operator menekan Selesai. | Ditolak saat diproses; terverifikasi setelah selesai. |
| U-29 | KF-13 | Supervisor dan manajer membuka dashboard. | Kartu KPI, umpan, panel peringatan, grafik, dan status zona tampil. |
| U-30 | KF-13 | Operator memanggil API dashboard dan laporan. | Akses ditolak. |
| U-31 | KF-14 | Manajer membuka Laporan dan KPI, lalu mengunduh PDF dan Excel periode 7 hari. | Kedua berkas terunduh dan dapat dibuka. |
| U-32 | KF-14 | Manajer meminta laporan dengan tanggal akhir sebelum tanggal awal. | Ditolak dengan pesan kesalahan. |
| U-33 | KF-15 | Supervisor mengoreksi satu pengambilan 8 BRG-0001 dari halaman Aktivitas. | Aktivitas penyesuaian dibuat, stok kembali, catatan asal tetap ada. |
| U-34 | KF-15 | Supervisor mengoreksi aktivitas yang sama untuk kedua kalinya; operator mencoba mengoreksi. | Keduanya ditolak. |
| U-35 | KNF-02 | Memeriksa penyimpanan kata sandi pada tabel pengguna. | Kata sandi tersimpan sebagai hash bcrypt. |
| U-36 | KNF-07 | Server dihentikan saat dashboard terbuka, lalu dijalankan kembali. | Koneksi tersambung ulang tanpa memuat ulang halaman. |
| U-37 | KF-01 | Pengguna sah login 11 kali berturut-turut dari satu perangkat. | Seluruh login diterima karena kata sandinya benar. |
| U-38 | KF-01 | Login dengan kata sandi salah 11 kali berturut-turut. | Percobaan ke-11 dibatasi. |
