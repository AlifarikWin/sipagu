/**
 * Perhitungan indikator kinerja gudang sesuai definisi operasional Tabel 2.11.
 * Aktivitas yang sudah dikoreksi (dibalik oleh penyesuaian) tidak dihitung sebagai kejadian yang sah.
 */
const { pool } = require("../db");
const config = require("../config");

const BELUM_DIKOREKSI = "NOT EXISTS (SELECT 1 FROM aktivitas k WHERE k.id_aktivitas_ref = a.id_aktivitas)";
const bulat = (n, d = 1) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d);

/** Throughput: unit masuk (penerimaan) + unit keluar (pengiriman) per jam operasional. */
async function throughput(dari, sampai) {
  const [[r]] = await pool.query(
    `SELECT COALESCE(SUM(CASE WHEN a.jenis_aktivitas = 'penerimaan' THEN a.jumlah END), 0) AS masuk,
            COALESCE(SUM(CASE WHEN a.jenis_aktivitas = 'pengiriman' THEN a.jumlah END), 0) AS keluar,
            COUNT(DISTINCT DATE_FORMAT(a.waktu, '%Y-%m-%d %H')) AS jam_operasional
       FROM aktivitas a WHERE a.waktu >= ? AND a.waktu < ? AND a.jenis_aktivitas <> 'penyesuaian' AND ${BELUM_DIKOREKSI}`,
    [dari, sampai]);
  const unit = Number(r.masuk) + Number(r.keluar);
  const jam = Number(r.jam_operasional);
  return { nilai: jam ? bulat(unit / jam) : null, unit, unit_masuk: Number(r.masuk), unit_keluar: Number(r.keluar), jam_operasional: jam };
}

/** Unit yang diproses dalam 60 menit terakhir (kartu throughput pada dashboard). */
async function throughputSejamTerakhir(sekarang = new Date()) {
  const [[r]] = await pool.query(
    `SELECT COALESCE(SUM(a.jumlah), 0) AS unit FROM aktivitas a
      WHERE a.waktu >= ? AND a.waktu <= ? AND a.jenis_aktivitas IN ('penerimaan','pengiriman') AND ${BELUM_DIKOREKSI}`,
    [new Date(sekarang - 3600e3), sekarang]);
  return Number(r.unit);
}

/**
 * Dock-to-stock time: rata-rata selisih waktu antara penerimaan dan penempatan barang yang sama.
 * Unit penempatan dipasangkan dengan unit penerimaan secara first in first out per barang,
 * lalu dirata-ratakan berbobot jumlah unit.
 */
async function dockToStock(dari, sampai) {
  const [rows] = await pool.query(
    `SELECT a.id_barang, a.jenis_aktivitas, a.jumlah, a.waktu FROM aktivitas a
      WHERE a.jenis_aktivitas IN ('penerimaan','penempatan') AND a.waktu < ? AND ${BELUM_DIKOREKSI}
        AND a.id_barang IN (SELECT DISTINCT p.id_barang FROM aktivitas p WHERE p.jenis_aktivitas = 'penempatan' AND p.waktu >= ? AND p.waktu < ?)
      ORDER BY a.id_barang, a.waktu, a.id_aktivitas`,
    [sampai, dari, sampai]);
  let totalMenitUnit = 0, unit = 0;
  const antre = new Map();
  for (const r of rows) {
    const q = antre.get(r.id_barang) || antre.set(r.id_barang, []).get(r.id_barang);
    const t = new Date(r.waktu).getTime();
    if (r.jenis_aktivitas === "penerimaan") { q.push({ t, sisa: r.jumlah }); continue; }
    let perlu = r.jumlah;
    const dihitung = t >= dari.getTime();
    while (perlu > 0 && q.length) {
      const h = q[0], ambil = Math.min(perlu, h.sisa);
      if (dihitung) { totalMenitUnit += ((t - h.t) / 60000) * ambil; unit += ambil; }
      h.sisa -= ambil; perlu -= ambil;
      if (!h.sisa) q.shift();
    }
  }
  return { nilai: unit ? bulat(totalMenitUnit / unit) : null, unit };
}

/** Akurasi picking: persentase pengambilan yang tidak memerlukan koreksi. */
async function akurasiPicking(dari, sampai) {
  const [[r]] = await pool.query(
    `SELECT COUNT(*) AS total, SUM(EXISTS (SELECT 1 FROM aktivitas k WHERE k.id_aktivitas_ref = a.id_aktivitas)) AS dikoreksi
       FROM aktivitas a WHERE a.jenis_aktivitas = 'pengambilan' AND a.waktu >= ? AND a.waktu < ?`, [dari, sampai]);
  const total = Number(r.total), salah = Number(r.dikoreksi || 0);
  return { nilai: total ? bulat(((total - salah) / total) * 100) : null, total, dikoreksi: salah };
}

/** Akurasi persediaan: persentase lokasi tanpa selisih saat stock opname dibanding seluruh lokasi yang dihitung. */
async function akurasiPersediaan(dari, sampai) {
  const [[r]] = await pool.query(
    `SELECT COUNT(*) AS lokasi, SUM(berselisih) AS berselisih FROM (
       SELECT a.id_lokasi_tujuan, MAX(a.jumlah <> a.jumlah_sistem) AS berselisih FROM aktivitas a
        WHERE a.jenis_aktivitas = 'opname' AND a.waktu >= ? AND a.waktu < ? AND ${BELUM_DIKOREKSI}
        GROUP BY a.id_lokasi_tujuan) x`, [dari, sampai]);
  const total = Number(r.lokasi), selisih = Number(r.berselisih || 0);
  return { nilai: total ? bulat(((total - selisih) / total) * 100) : null, lokasi: total, berselisih: selisih };
}

/** Keempat KPI untuk suatu periode [dari, sampai). */
async function hitung(dari, sampai) {
  const [t, d, p, s] = await Promise.all([throughput(dari, sampai), dockToStock(dari, sampai), akurasiPicking(dari, sampai), akurasiPersediaan(dari, sampai)]);
  return { throughput_per_jam: t, dock_to_stock_menit: d, akurasi_picking: p, akurasi_persediaan: s, target: config.target };
}

module.exports = { hitung, throughputSejamTerakhir, dockToStock, akurasiPicking, BELUM_DIKOREKSI };
