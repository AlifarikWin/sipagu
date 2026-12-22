const express = require("express");
const { pool } = require("../db");
const { requireRole } = require("../middleware/auth");
const { listQuery, like } = require("../lib/util");

const router = express.Router();

/** Stok satu barang di satu lokasi (dipakai layar operator: "Tersedia ..."). */
router.get("/cek", async (req, res, next) => {
  try {
    const kb = String(req.query.kode_barang || "").trim().toUpperCase();
    const kl = String(req.query.kode_lokasi || "").trim().toUpperCase();
    const [r] = await pool.query(
      `SELECT COALESCE(s.jumlah, 0) AS jumlah FROM barang b JOIN lokasi l ON l.kode_lokasi = ?
         LEFT JOIN stok s ON s.id_barang = b.id_barang AND s.id_lokasi = l.id_lokasi WHERE b.kode_barcode = ?`, [kl, kb]);
    res.json({ jumlah: r[0] ? Number(r[0].jumlah) : 0 });
  } catch (e) { next(e); }
});

/** Daftar stok per barang beserta rincian per lokasi. */
router.get("/", requireRole("supervisor", "manajer"), async (req, res, next) => {
  try {
    const { q, page, limit } = listQuery.parse(req.query);
    const zona = String(req.query.zona || "").trim();
    const status = String(req.query.status || "");
    const where = [], args = [];
    if (q) { where.push("(b.kode_barcode LIKE ? OR b.nama_barang LIKE ?)"); args.push(like(q), like(q)); }
    const totalExpr = zona
      ? "COALESCE((SELECT SUM(s.jumlah) FROM stok s JOIN lokasi l ON l.id_lokasi = s.id_lokasi WHERE s.id_barang = b.id_barang AND l.zona = ?), 0)"
      : "COALESCE((SELECT SUM(s.jumlah) FROM stok s WHERE s.id_barang = b.id_barang), 0)";
    const totalArgs = zona ? [zona] : [];
    const having = status === "kurang" ? " HAVING total < b.stok_minimum" : status === "ada" ? " HAVING total > 0" : "";
    const base = `SELECT b.id_barang, b.kode_barcode, b.nama_barang, b.satuan, b.stok_minimum, k.nama_kategori, ${totalExpr} AS total
      FROM barang b JOIN kategori k ON k.id_kategori = b.id_kategori${where.length ? " WHERE " + where.join(" AND ") : ""}${having}`;
    const [[{ n }]] = await pool.query(`SELECT COUNT(*) AS n FROM (${base}) x`, [...totalArgs, ...args]);
    const [rows] = await pool.query(`${base} ORDER BY b.nama_barang LIMIT ? OFFSET ?`, [...totalArgs, ...args, limit, (page - 1) * limit]);
    let rincian = [];
    if (rows.length) {
      [rincian] = await pool.query(
        `SELECT s.id_barang, l.kode_lokasi, l.zona, s.jumlah, s.diperbarui_pada FROM stok s JOIN lokasi l ON l.id_lokasi = s.id_lokasi
          WHERE s.jumlah > 0 AND s.id_barang IN (?)${zona ? " AND l.zona = ?" : ""}
          ORDER BY FIELD(l.kode_lokasi, 'DOCK-OUT', 'DOCK-IN') DESC, l.kode_lokasi`,
        zona ? [rows.map((r) => r.id_barang), zona] : [rows.map((r) => r.id_barang)]);
    }
    const data = rows.map((r) => ({ ...r, total: Number(r.total), lokasi: rincian.filter((x) => x.id_barang === r.id_barang) }));
    res.json({ data, meta: { total: n, page, limit, pages: Math.max(1, Math.ceil(n / limit)) } });
  } catch (e) { next(e); }
});

module.exports = router;
