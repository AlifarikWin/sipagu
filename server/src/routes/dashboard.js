const express = require("express");
const { pool } = require("../db");
const config = require("../config");
const { SELECT_AKT } = require("../lib/aktivitas");
const kpi = require("../lib/kpi");
const P = require("../lib/peringatan");

const router = express.Router();

/**
 * Data awal dashboard pemantauan (Gambar 3.8). Selanjutnya dashboard diperbarui lewat event WebSocket
 * dan memuat ulang ringkasan ini bila ada perubahan.
 */
router.get("/", async (req, res, next) => {
  try {
    const sekarang = new Date();
    const awalHari = new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate());
    const besok = new Date(awalHari.getTime() + 864e5);
    const boleh = P.jenisUntuk(req.user.peran);

    const [[[hari]], [perJam], [zona], [dock], [terkini], indikator, sejam, [[{ aktif }]], [peringatan]] = await Promise.all([
      pool.query(`SELECT COUNT(*) AS aktivitas,
          COALESCE(SUM(CASE WHEN jenis_aktivitas = 'penerimaan' THEN jumlah END), 0) AS unit_masuk,
          COALESCE(SUM(CASE WHEN jenis_aktivitas = 'pengiriman' THEN jumlah END), 0) AS unit_keluar,
          COUNT(DISTINCT CASE WHEN jenis_aktivitas <> 'penyesuaian' THEN id_pengguna END) AS operator_aktif
        FROM aktivitas WHERE waktu >= ? AND waktu < ?`, [awalHari, besok]),
      pool.query(`SELECT HOUR(a.waktu) AS jam,
          COALESCE(SUM(CASE WHEN a.jenis_aktivitas = 'penerimaan' THEN a.jumlah END), 0) AS masuk,
          COALESCE(SUM(CASE WHEN a.jenis_aktivitas = 'pengiriman' THEN a.jumlah END), 0) AS keluar,
          COUNT(*) AS aktivitas
        FROM aktivitas a WHERE a.waktu >= ? AND a.waktu < ? AND ${kpi.BELUM_DIKOREKSI} AND a.jenis_aktivitas <> 'penyesuaian' GROUP BY HOUR(a.waktu)`, [awalHari, besok]),
      pool.query(`SELECT l.zona, COUNT(*) AS lokasi, COALESCE(SUM(l.kapasitas), 0) AS kapasitas,
          COALESCE(SUM((SELECT SUM(s.jumlah) FROM stok s WHERE s.id_lokasi = l.id_lokasi)), 0) AS terisi,
          (SELECT COUNT(DISTINCT a.id_aktivitas) FROM aktivitas a JOIN lokasi x ON x.id_lokasi IN (a.id_lokasi_asal, a.id_lokasi_tujuan)
            WHERE a.waktu >= ? AND x.zona = l.zona) AS aktivitas
        FROM lokasi l WHERE l.kode_lokasi NOT IN ('DOCK-IN','DOCK-OUT') GROUP BY l.zona ORDER BY l.zona`, [awalHari]),
      pool.query(`SELECT l.kode_lokasi, COALESCE(SUM(s.jumlah), 0) AS terisi, COUNT(DISTINCT CASE WHEN s.jumlah > 0 THEN s.id_barang END) AS barang,
          (SELECT COUNT(*) FROM aktivitas a WHERE a.waktu >= ? AND l.id_lokasi IN (a.id_lokasi_asal, a.id_lokasi_tujuan)) AS aktivitas
        FROM lokasi l LEFT JOIN stok s ON s.id_lokasi = l.id_lokasi WHERE l.kode_lokasi IN ('DOCK-IN','DOCK-OUT') GROUP BY l.id_lokasi`, [awalHari]),
      pool.query(`${SELECT_AKT} ORDER BY a.waktu DESC, a.id_aktivitas DESC LIMIT 15`),
      kpi.hitung(awalHari, besok),
      kpi.throughputSejamTerakhir(sekarang),
      pool.query("SELECT COUNT(*) AS aktif FROM peringatan WHERE status = 'baru' AND jenis IN (?)", [boleh]),
      pool.query(`${P.SELECT_PER} WHERE pr.status = 'baru' AND pr.jenis IN (?) ORDER BY FIELD(pr.tingkat, 'tinggi', 'sedang', 'info'), pr.dibuat_pada DESC LIMIT 5`, [boleh]),
    ]);

    const jam = Array.from({ length: 24 }, (_, h) => {
      const r = perJam.find((x) => x.jam === h);
      return { jam: h, masuk: Number(r?.masuk || 0), keluar: Number(r?.keluar || 0), aktivitas: Number(r?.aktivitas || 0) };
    });
    const dk = (kode) => {
      const d = dock.find((x) => x.kode_lokasi === kode) || {};
      return { kode, terisi: Number(d.terisi || 0), barang: Number(d.barang || 0), aktivitas: Number(d.aktivitas || 0) };
    };
    res.json({
      data: {
        hari_ini: { aktivitas: Number(hari.aktivitas), unit_masuk: Number(hari.unit_masuk), unit_keluar: Number(hari.unit_keluar), operator_aktif: Number(hari.operator_aktif) },
        kpi: {
          throughput_sejam: sejam,
          dock_to_stock_menit: indikator.dock_to_stock_menit,
          akurasi_picking: indikator.akurasi_picking,
          akurasi_persediaan: indikator.akurasi_persediaan,
          target: config.target,
        },
        peringatan: { aktif: Number(aktif), daftar: peringatan },
        per_jam: jam,
        dock: [dk("DOCK-IN"), dk("DOCK-OUT")],
        zona: zona.map((z) => ({ zona: z.zona, lokasi: Number(z.lokasi), kapasitas: Number(z.kapasitas), terisi: Number(z.terisi), aktivitas: Number(z.aktivitas) })),
        terkini,
        waktu_server: sekarang.toISOString(),
      },
    });
  } catch (e) { next(e); }
});

module.exports = router;
