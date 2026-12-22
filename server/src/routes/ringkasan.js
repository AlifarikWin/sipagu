const express = require("express");
const { pool } = require("../db");
const router = express.Router();

/** Ringkasan untuk halaman beranda */
router.get("/", async (_req, res, next) => {
  try {
    const [[r]] = await pool.query(`SELECT
      (SELECT COUNT(*) FROM barang) AS barang,
      (SELECT COUNT(*) FROM kategori) AS kategori,
      (SELECT COUNT(*) FROM lokasi) AS lokasi,
      (SELECT COUNT(*) FROM pengguna WHERE status_aktif = 1) AS pengguna_aktif,
      (SELECT COUNT(*) FROM barang b WHERE b.stok_minimum > COALESCE((SELECT SUM(s.jumlah) FROM stok s WHERE s.id_barang = b.id_barang), 0)) AS di_bawah_minimum`);
    res.json({ data: r });
  } catch (e) { next(e); }
});

module.exports = router;
