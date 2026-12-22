/**
 * Modul aturan peringatan (Subbab 2.3, Tabel 2.12).
 * Dievaluasi setelah setiap aktivitas tersimpan, dan secara berkala untuk aturan berbasis waktu.
 */
const { pool } = require("../db");
const config = require("../config");
const { broadcast } = require("../socket");
const { badRequest, notFound, conflict } = require("./errors");
const { DOCK_IN, DOCK_OUT } = require("./aktivitas");

const JENIS = ["stok_minimum", "penempatan_terlambat", "selisih_opname"];
const LABEL = { stok_minimum: "Stok minimum", penempatan_terlambat: "Penempatan terlambat", selisih_opname: "Selisih stock opname" };

const SELECT_PER = `SELECT pr.id_peringatan, pr.jenis, pr.pesan, pr.tingkat, pr.status, pr.catatan, pr.dibuat_pada, pr.ditangani_pada,
    pr.id_barang, b.kode_barcode, b.nama_barang, b.satuan, b.stok_minimum,
    pr.id_dokumen, d.no_dokumen, d.jenis AS jenis_dokumen,
    pr.id_aktivitas, a.jumlah AS akt_jumlah, a.jumlah_sistem AS akt_jumlah_sistem, a.waktu AS akt_waktu, lt.kode_lokasi,
    pr.ditangani_oleh, pg.nama AS penangan
  FROM peringatan pr
  LEFT JOIN barang b ON b.id_barang = pr.id_barang
  LEFT JOIN dokumen d ON d.id_dokumen = pr.id_dokumen
  LEFT JOIN aktivitas a ON a.id_aktivitas = pr.id_aktivitas
  LEFT JOIN lokasi lt ON lt.id_lokasi = a.id_lokasi_tujuan
  LEFT JOIN pengguna pg ON pg.id_pengguna = pr.ditangani_oleh`;

/** Penerima per jenis peringatan sesuai kolom "Penerima" pada Tabel 2.12. */
const penerima = (jenis) => (jenis === "selisih_opname" ? ["peran:supervisor", "peran:manajer"] : ["peran:supervisor"]);
/** Jenis peringatan yang boleh dilihat suatu peran. */
const jenisUntuk = (peran) => (peran === "manajer" ? ["selisih_opname"] : JENIS);

// Antrean sederhana agar dua aktivitas yang bersamaan tidak membuat peringatan ganda.
let antrean = Promise.resolve();
// fn dipanggil tanpa argumen agar hasil antrean sebelumnya tidak terbaca sebagai parameter waktu.
const berurutan = (fn) => (antrean = antrean.then(() => fn(), () => fn()));

const jamMenit = (d) => `${String(d.getHours()).padStart(2, "0")}.${String(d.getMinutes()).padStart(2, "0")}`;
const potong = (s) => (s.length > 255 ? s.slice(0, 252) + "..." : s);

async function adaTerbuka(jenis, kolom, id) {
  const [r] = await pool.query(`SELECT 1 FROM peringatan WHERE jenis = ? AND status = 'baru' AND ${kolom} = ? LIMIT 1`, [jenis, id]);
  return r.length > 0;
}

async function buat(p, waktu) {
  const kolom = ["jenis", "pesan", "id_barang", "id_dokumen", "id_aktivitas", "tingkat"];
  const nilai = [p.jenis, potong(p.pesan), p.id_barang ?? null, p.id_dokumen ?? null, p.id_aktivitas ?? null, p.tingkat];
  if (waktu) { kolom.push("dibuat_pada"); nilai.push(waktu); }
  const [ins] = await pool.query(`INSERT INTO peringatan (${kolom.join(", ")}) VALUES (${kolom.map(() => "?").join(", ")})`, nilai);
  return ambil(ins.insertId);
}

async function ambil(id) {
  const [r] = await pool.query(`${SELECT_PER} WHERE pr.id_peringatan = ?`, [id]);
  return r[0];
}

/** Aturan 1: total stok barang di seluruh lokasi simpan (rak) lebih kecil dari stok minimum. */
async function cekStokMinimum(idBarang, waktu) {
  const [[b]] = await pool.query(
    `SELECT b.id_barang, b.nama_barang, b.satuan, b.stok_minimum,
       COALESCE((SELECT SUM(s.jumlah) FROM stok s JOIN lokasi l ON l.id_lokasi = s.id_lokasi
                  WHERE s.id_barang = b.id_barang AND l.kode_lokasi NOT IN (?, ?)), 0) AS total
     FROM barang b WHERE b.id_barang = ?`, [DOCK_IN, DOCK_OUT, idBarang]);
  if (!b || b.stok_minimum <= 0 || Number(b.total) >= b.stok_minimum) return null;
  if (await adaTerbuka("stok_minimum", "id_barang", idBarang)) return null;
  const total = Number(b.total);
  return buat({
    jenis: "stok_minimum", id_barang: idBarang, tingkat: total === 0 ? "tinggi" : "sedang",
    pesan: `Stok ${b.nama_barang} di rak tinggal ${total} ${b.satuan}, di bawah stok minimum ${b.stok_minimum} ${b.satuan}.`,
  }, waktu);
}

/** Aturan 3: hasil hitung fisik berbeda dengan stok tercatat. Satu peringatan untuk setiap aktivitas opname yang berselisih. */
async function cekSelisihOpname(a, waktu) {
  if (a.jenis_aktivitas !== "opname" || a.jumlah_sistem == null || a.jumlah === a.jumlah_sistem) return null;
  const selisih = a.jumlah - a.jumlah_sistem;
  return buat({
    jenis: "selisih_opname", id_barang: a.id_barang, id_aktivitas: a.id_aktivitas, tingkat: "tinggi",
    pesan: `Selisih stock opname di ${a.lokasi_tujuan}: ${a.nama_barang} tercatat ${a.jumlah_sistem}, hasil hitung ${a.jumlah} (selisih ${selisih > 0 ? "+" : ""}${selisih} ${a.satuan}).`,
  }, waktu);
}

/**
 * Waktu penerimaan tertua yang barangnya masih berada di DOCK-IN, dengan asumsi first in first out:
 * stok DOCK-IN saat ini dianggap berasal dari penerimaan-penerimaan terakhir.
 */
async function penerimaanTertuaDiDock(idBarang, sisa) {
  const [rows] = await pool.query(
    `SELECT a.waktu, a.jumlah, a.id_dokumen, d.no_dokumen FROM aktivitas a LEFT JOIN dokumen d ON d.id_dokumen = a.id_dokumen
      WHERE a.id_barang = ? AND a.jenis_aktivitas = 'penerimaan'
        AND NOT EXISTS (SELECT 1 FROM aktivitas k WHERE k.id_aktivitas_ref = a.id_aktivitas)
      ORDER BY a.waktu DESC, a.id_aktivitas DESC LIMIT 500`, [idBarang]);
  let n = 0;
  for (const r of rows) { n += r.jumlah; if (n >= sisa) return r; }
  return rows[rows.length - 1] || null;
}

/** Aturan 2: barang berada di DOCK-IN melebihi batas waktu tanpa dicatat penempatannya. */
async function cekPenempatanTerlambat(sekarang = new Date()) {
  const batas = config.peringatan.penempatanBatasMenit;
  const [dock] = await pool.query(
    `SELECT s.id_barang, s.jumlah, b.nama_barang, b.satuan FROM stok s JOIN lokasi l ON l.id_lokasi = s.id_lokasi
       JOIN barang b ON b.id_barang = s.id_barang WHERE l.kode_lokasi = ? AND s.jumlah > 0`, [DOCK_IN]);
  const baru = [];
  for (const s of dock) {
    const r = await penerimaanTertuaDiDock(s.id_barang, s.jumlah);
    if (!r) continue;
    const menit = Math.floor((sekarang - new Date(r.waktu)) / 60000);
    if (menit < batas || (await adaTerbuka("penempatan_terlambat", "id_barang", s.id_barang))) continue;
    baru.push(await buat({
      jenis: "penempatan_terlambat", id_barang: s.id_barang, id_dokumen: r.id_dokumen, tingkat: "sedang",
      pesan: `${s.nama_barang} (${s.jumlah} ${s.satuan}) berada di DOCK-IN sejak ${jamMenit(new Date(r.waktu))} (${menit} menit) dan belum ditempatkan${r.no_dokumen ? `. Dokumen ${r.no_dokumen}` : ""}.`,
    }, sekarang));
  }
  return baru;
}

/** Dievaluasi setelah aktivitas tersimpan (Gambar 2.3). Mengembalikan peringatan yang baru muncul. */
function evaluasi(a, waktu) {
  return berurutan(async () => {
    const hasil = [await cekSelisihOpname(a, waktu)];
    if (!["penerimaan", "pengiriman"].includes(a.jenis_aktivitas)) hasil.push(await cekStokMinimum(a.id_barang, waktu));
    return hasil.filter(Boolean);
  });
}

function siarkan(list) {
  for (const p of list) broadcast("peringatan:baru", p, penerima(p.jenis));
}

/** Menindaklanjuti peringatan: mencatat catatan penanganan lalu menandainya selesai. */
async function tangani(id, catatan, userId) {
  const teks = String(catatan || "").trim();
  if (teks.length < 5) throw badRequest("Catatan penanganan wajib diisi.", { catatan: "Tuliskan hasil penanganan minimal 5 karakter." });
  if (teks.length > 255) throw badRequest("Catatan terlalu panjang.", { catatan: "Maksimal 255 karakter." });
  const [u] = await pool.query(
    "UPDATE peringatan SET status = 'selesai', catatan = ?, ditangani_oleh = ?, ditangani_pada = NOW() WHERE id_peringatan = ? AND status = 'baru'",
    [teks, userId, id]);
  if (!u.affectedRows) {
    const ada = await ambil(id);
    if (!ada) throw notFound("Peringatan");
    throw conflict(`Peringatan ini sudah ditangani oleh ${ada.penangan || "pengguna lain"}.`);
  }
  const p = await ambil(id);
  broadcast("peringatan:selesai", p, penerima(p.jenis));
  return p;
}

let timer = null;
/** Menjalankan pemeriksaan berkala aturan penempatan terlambat. */
function mulaiPenjadwal() {
  const jalan = () => berurutan(cekPenempatanTerlambat).then(siarkan).catch((e) => console.error("[peringatan]", e.message));
  jalan();
  timer = setInterval(jalan, config.peringatan.intervalCekDetik * 1000);
  timer.unref();
}

module.exports = {
  JENIS, LABEL, SELECT_PER, jenisUntuk, penerima, ambil, evaluasi, siarkan, tangani,
  cekPenempatanTerlambat: (t) => berurutan(() => cekPenempatanTerlambat(t)), mulaiPenjadwal,
};
