/**
 * Data demo: MENGHAPUS seluruh data, lalu membuat ulang data awal dan riwayat operasional
 * 14 hari terakhir (hari Minggu libur) melalui logika pencatatan yang sama dengan aplikasi,
 * sehingga stok, peringatan, KPI, dan laporan konsisten satu sama lain.
 *
 *   npm run db:demo
 */
const path = require("path");
const { execFileSync } = require("child_process");

execFileSync(process.execPath, [path.join(__dirname, "init.js"), "--reset"], { stdio: "inherit", env: process.env });

const { pool } = require("../src/db");
const lib = require("../src/lib/aktivitas");
const P = require("../src/lib/peringatan");

// Pembangkit acak dengan benih tetap agar hasil demo selalu sama.
let benih = 20261115;
const acak = () => { benih |= 0; benih = (benih + 0x6d2b79f5) | 0; let t = Math.imul(benih ^ (benih >>> 15), 1 | benih); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const antara = (a, b) => a + Math.floor(acak() * (b - a + 1));
const pilih = (arr) => arr[Math.floor(acak() * arr.length)];
const menit = (t, m) => new Date(t.getTime() + m * 60000);

const PEMASOK = ["PT Sumber Pangan Lestari", "CV Mitra Niaga", "PT Indo Distribusi", "PT Cahaya Sentosa"];
const PELANGGAN = ["Toko Berkah Jaya", "Minimarket Sinar", "Toko Makmur", "Swalayan Harapan", "Toko Sejahtera", "Koperasi Karyawan"];
const CATATAN = {
  stok_minimum: ["Sudah diajukan pembelian ulang ke bagian pengadaan.", "Pesanan ke pemasok sudah dikirim, estimasi datang besok.", "Dikoordinasikan dengan pengadaan untuk penambahan stok."],
  selisih_opname: ["Dihitung ulang bersama operator, selisih karena barang rusak dipisahkan ke area retur.", "Ditemukan salah taruh di rak sebelah, sudah dicatat mutasinya.", "Selisih karena kemasan pecah saat penurunan, sudah dibuat berita acara."],
  penempatan_terlambat: ["Operator sedang menangani pengiriman mendesak, penempatan sudah diselesaikan.", "Rak tujuan penuh, dipindahkan ke rak lain setelah mutasi.", "Sudah diingatkan ke operator shift dan barang telah ditempatkan."],
};

async function main() {
  const [peng] = await pool.query("SELECT id_pengguna, username FROM pengguna");
  const id = Object.fromEntries(peng.map((u) => [u.username, u.id_pengguna]));
  const operator = [id.operator1, id.operator2];
  const [barang] = await pool.query("SELECT kode_barcode, stok_minimum FROM barang ORDER BY id_barang");
  const [rak] = await pool.query("SELECT kode_lokasi, kapasitas FROM lokasi WHERE zona <> 'DOCK' ORDER BY kode_lokasi");

  // model stok di memori untuk merencanakan aktivitas yang sah
  const stok = new Map();
  const ambil = (b, l) => stok.get(`${b}|${l}`) || 0;
  const ubah = (b, l, d) => stok.set(`${b}|${l}`, ambil(b, l) + d);
  const isiRak = (l) => [...stok].filter(([k]) => k.endsWith(`|${l}`)).reduce((n, [, v]) => n + v, 0);
  const rakUntuk = (b, n) => {
    const kandidat = rak.filter((r) => r.kapasitas - isiRak(r.kode_lokasi) >= n);
    const sama = kandidat.filter((r) => ambil(b, r.kode_lokasi) > 0);
    return (sama.length ? pilih(sama) : kandidat.sort((x, y) => isiRak(x.kode_lokasi) - isiRak(y.kode_lokasi))[0])?.kode_lokasi;
  };

  const sekarang = new Date();
  const batasHariIni = menit(sekarang, -5);
  const antre = []; // { t, jalan }
  const jadwal = (t, jalan) => antre.push({ t, jalan });
  let noSj = 0, noSo = 0;
  const dokumen = [];
  const catat = async (body, user, t) => {
    if (t > batasHariIni) return null;
    try {
      const r = await lib.catat(body, user, { waktu: t });
      await P.evaluasi(r.aktivitas, t);
      return r.aktivitas;
    } catch { return null; }
  };

  for (let h = 13; h >= 0; h--) {
    const hari = new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate() - h);
    if (hari.getDay() === 0 && h > 0) continue; // Minggu libur (hari ini tetap diisi untuk demo)
    const awal = h === 13; // hari pertama: pengisian stok awal gudang
    const jam = (j, m = 0) => new Date(hari.getFullYear(), hari.getMonth(), hari.getDate(), j, m);
    const pakaiOp = () => pilih(operator);

    // penerimaan: 2-3 dokumen per hari
    for (let i = 0, n = awal ? 4 : 2; i < n; i++) {
      const t0 = jam(antara(8, 13), antara(0, 59));
      if (t0 > batasHariIni) continue;
      const tahun = t0.getFullYear();
      const [ins] = await pool.query("INSERT INTO dokumen (no_dokumen, jenis, mitra, status, id_pengguna, tanggal) VALUES (?, 'penerimaan', ?, 'diproses', ?, ?)",
        [`SJ-${tahun}-${String(++noSj).padStart(4, "0")}`, pilih(PEMASOK), operator[0], t0]);
      const d = { id: ins.insertId, baris: 0, selesai: t0 };
      dokumen.push(d);
      const op = pakaiOp();
      const daftar = [...barang].sort(() => acak() - 0.5).slice(0, awal ? 6 : antara(2, 4));
      daftar.forEach((b, k) => {
        const t = menit(t0, k * antara(2, 5));
        const n = awal ? antara(25, 40) : antara(8, 20);
        jadwal(t, async () => {
          if (!(await catat({ jenis_aktivitas: "penerimaan", kode_barang: b.kode_barcode, jumlah: n, id_dokumen: d.id }, op, t))) return;
          ubah(b.kode_barcode, "DOCK-IN", n); d.baris++; d.selesai = t;
          // penempatan: umumnya 10-50 menit, kadang terlambat
          const tunda = acak() < 0.12 ? antara(75, 140) : antara(10, 50);
          const tp = menit(t, tunda);
          jadwal(tp, async () => {
            const ada = ambil(b.kode_barcode, "DOCK-IN");
            const r = ada && rakUntuk(b.kode_barcode, ada);
            if (r && (await catat({ jenis_aktivitas: "penempatan", kode_barang: b.kode_barcode, kode_lokasi_tujuan: r, jumlah: ada }, op, tp))) {
              ubah(b.kode_barcode, "DOCK-IN", -ada); ubah(b.kode_barcode, r, ada);
            }
          });
        });
      });
    }

    // pengambilan dan pengiriman: 3-4 dokumen per hari
    for (let i = 0, n = antara(3, 4); i < n; i++) {
      const t0 = jam(antara(9, 15), antara(0, 59));
      if (t0 > batasHariIni) continue;
      const op = pakaiOp();
      jadwal(t0, async () => {
        const tersedia = [...stok].filter(([k, v]) => v >= 3 && !k.includes("DOCK")).map(([k, v]) => ({ b: k.split("|")[0], l: k.split("|")[1], v }));
        if (!tersedia.length) return;
        const [ins] = await pool.query("INSERT INTO dokumen (no_dokumen, jenis, mitra, status, id_pengguna, tanggal) VALUES (?, 'pengiriman', ?, 'diproses', ?, ?)",
          [`SO-${t0.getFullYear()}-${String(++noSo).padStart(4, "0")}`, pilih(PELANGGAN), op, t0]);
        const d = { id: ins.insertId, baris: 0, selesai: t0 };
        dokumen.push(d);
        const baris = tersedia.sort(() => acak() - 0.5).slice(0, antara(2, 4));
        let t = t0;
        for (const x of baris) {
          t = menit(t, antara(3, 8));
          const n = Math.min(x.v, antara(4, 12));
          const a = await catat({ jenis_aktivitas: "pengambilan", kode_barang: x.b, kode_lokasi_asal: x.l, jumlah: n, id_dokumen: d.id }, op, t);
          if (!a) continue;
          ubah(x.b, x.l, -n); ubah(x.b, "DOCK-OUT", n); d.baris++; d.selesai = t;
          if (acak() < 0.08) { // salah ambil, dikoreksi supervisor
            const tk = menit(t, antara(4, 15));
            if (tk <= batasHariIni) { await lib.koreksi(a.id_aktivitas, id.supervisor, { waktu: tk }).then(() => { ubah(x.b, x.l, n); ubah(x.b, "DOCK-OUT", -n); }).catch(() => {}); }
          }
        }
        const tk = menit(t, antara(10, 35));
        jadwal(tk, async () => {
          for (const x of barang) {
            const n = ambil(x.kode_barcode, "DOCK-OUT");
            if (n > 0 && (await catat({ jenis_aktivitas: "pengiriman", kode_barang: x.kode_barcode, jumlah: n, id_dokumen: d.id }, op, tk))) {
              ubah(x.kode_barcode, "DOCK-OUT", -n); d.selesai = tk;
            }
          }
        });
      });
    }

    // mutasi lokasi
    for (let i = 0, n = antara(0, 2); i < n; i++) {
      const t = jam(antara(10, 15), antara(0, 59));
      jadwal(t, async () => {
        const isi = [...stok].filter(([k, v]) => v > 2 && !k.includes("DOCK"));
        if (!isi.length) return;
        const [k, v] = pilih(isi);
        const [b, l] = k.split("|");
        const n = antara(1, Math.min(10, v));
        const ke = rak.map((r) => r.kode_lokasi).filter((x) => x !== l && rak.find((r) => r.kode_lokasi === x).kapasitas - isiRak(x) >= n)[0];
        if (ke && (await catat({ jenis_aktivitas: "mutasi", kode_barang: b, kode_lokasi_asal: l, kode_lokasi_tujuan: ke, jumlah: n }, pakaiOp(), t))) { ubah(b, l, -n); ubah(b, ke, n); }
      });
    }

    // stock opname: Rabu dan Sabtu sore
    if ([3, 6].includes(hari.getDay())) {
      const t0 = jam(15, 30);
      jadwal(t0, async () => {
        const isi = [...stok].filter(([k, v]) => v > 0 && !k.includes("DOCK")).sort(() => acak() - 0.5).slice(0, antara(5, 7));
        let t = t0;
        for (const [k, v] of isi) {
          t = menit(t, antara(2, 6));
          const [b, l] = k.split("|");
          const hitung = acak() < 0.2 ? Math.max(0, v - antara(1, 3)) : v;
          if (await catat({ jenis_aktivitas: "opname", kode_barang: b, kode_lokasi: l, jumlah: hitung }, pakaiOp(), t)) stok.set(k, hitung);
        }
      });
    }

    // menjalankan jadwal hari ini secara kronologis, termasuk pemeriksaan penempatan terlambat tiap 15 menit
    for (let m = 8 * 60; m <= 18 * 60; m += 15) {
      const t = jam(0, m);
      if (t > batasHariIni) break;
      for (;;) {
        antre.sort((a, b) => a.t - b.t);
        if (!antre.length || antre[0].t > t) break;
        await antre.shift().jalan();
      }
      await P.cekPenempatanTerlambat(t);
    }
    antre.length = 0;
  }

  // status dokumen: selesai bila ada aktivitas; yang lebih lama dari kemarin sudah diverifikasi
  const kemarin = new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate() - 1);
  for (const d of dokumen) {
    if (!d.baris) { await pool.query("DELETE FROM dokumen WHERE id_dokumen = ? AND NOT EXISTS (SELECT 1 FROM aktivitas WHERE id_dokumen = ?)", [d.id, d.id]); continue; }
    const hariIni = d.selesai >= new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate());
    if (hariIni && acak() < 0.5) continue; // masih diproses
    const status = d.selesai < kemarin ? "terverifikasi" : "selesai";
    await pool.query("UPDATE dokumen SET status = ?, id_verifikator = ? WHERE id_dokumen = ?", [status, status === "terverifikasi" ? id.supervisor : null, d.id]);
  }

  // peringatan yang muncul sebelum hari ini sudah ditangani supervisor
  const [lama] = await pool.query("SELECT id_peringatan, jenis, dibuat_pada FROM peringatan WHERE status = 'baru' AND dibuat_pada < ?", [kemarin]);
  for (const p of lama)
    await pool.query("UPDATE peringatan SET status = 'selesai', catatan = ?, ditangani_oleh = ?, ditangani_pada = ? WHERE id_peringatan = ?",
      [pilih(CATATAN[p.jenis]), id.supervisor, menit(new Date(p.dibuat_pada), antara(10, 90)), p.id_peringatan]);

  const [[r]] = await pool.query(`SELECT (SELECT COUNT(*) FROM aktivitas) AS aktivitas, (SELECT COUNT(*) FROM dokumen) AS dokumen,
    (SELECT COUNT(*) FROM peringatan) AS peringatan, (SELECT COUNT(*) FROM peringatan WHERE status = 'baru') AS terbuka`);
  console.log(`\nData demo 14 hari dibuat: ${r.aktivitas} aktivitas, ${r.dokumen} dokumen, ${r.peringatan} peringatan (${r.terbuka} belum ditangani).`);
  console.log("Data ini hanya untuk demo dan latihan. Jalankan \"npm run db:init -- --reset\" untuk kembali ke data kosong.\n");
}

main().catch((e) => { console.error("Gagal membuat data demo:", e.message); process.exitCode = 1; }).finally(() => pool.end());
