const express = require("express");
const { z } = require("zod");
const { pool } = require("../db");
const { requireRole } = require("../middleware/auth");
const { notFound } = require("../lib/errors");
const { listQuery, idParam, like, kodeSchema, teks, bilangan } = require("../lib/util");

const router = express.Router();

const schema = z.object({
  kode_barcode: kodeSchema("Kode barang", 50),
  nama_barang: teks("Nama barang", 100),
  id_kategori: z.coerce.number({ error: "Kategori wajib dipilih." }).int("Kategori wajib dipilih.").min(1, "Kategori wajib dipilih."),
  satuan: teks("Satuan", 20),
  stok_minimum: bilangan("Stok minimum"),
});

const SELECT = `SELECT b.id_barang, b.kode_barcode, b.nama_barang, b.id_kategori, k.nama_kategori, b.satuan, b.stok_minimum,
       COALESCE((SELECT SUM(s.jumlah) FROM stok s WHERE s.id_barang = b.id_barang), 0) AS total_stok
  FROM barang b JOIN kategori k ON k.id_kategori = b.id_kategori`;

router.get("/", async (req, res, next) => {
  try {
    const { q, page, limit } = listQuery.parse(req.query);
    const kategori = req.query.kategori ? idParam(req.query.kategori) : null;
    const where = [], args = [];
    if (q) { where.push("(b.kode_barcode LIKE ? OR b.nama_barang LIKE ?)"); args.push(like(q), like(q)); }
    if (kategori) { where.push("b.id_kategori = ?"); args.push(kategori); }
    const w = where.length ? " WHERE " + where.join(" AND ") : "";
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM barang b${w}`, args);
    const [rows] = await pool.query(`${SELECT}${w} ORDER BY b.nama_barang LIMIT ? OFFSET ?`, [...args, limit, (page - 1) * limit]);
    res.json({ data: rows, meta: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (e) { next(e); }
});

/** Usulan kode barang berikutnya, misalnya BRG-0013 */
router.get("/kode-berikutnya", async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      "SELECT MAX(CAST(SUBSTRING(kode_barcode, 5) AS UNSIGNED)) AS n FROM barang WHERE kode_barcode REGEXP '^BRG-[0-9]+$'"
    );
    const n = (rows[0].n || 0) + 1;
    res.json({ kode: "BRG-" + String(n).padStart(4, "0") });
  } catch (e) { next(e); }
});

/** Mencari barang berdasarkan kode hasil pemindaian */
router.get("/kode/:kode", async (req, res, next) => {
  try {
    const [rows] = await pool.query(`${SELECT} WHERE b.kode_barcode = ?`, [String(req.params.kode).trim().toUpperCase()]);
    if (!rows[0]) throw notFound(`Barang dengan kode ${req.params.kode}`);
    res.json({ data: rows[0] });
  } catch (e) { next(e); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const [rows] = await pool.query(`${SELECT} WHERE b.id_barang = ?`, [idParam(req.params.id)]);
    if (!rows[0]) throw notFound("Barang");
    res.json({ data: rows[0] });
  } catch (e) { next(e); }
});

router.post("/", requireRole("supervisor"), async (req, res, next) => {
  try {
    const d = schema.parse(req.body ?? {});
    const [r] = await pool.query(
      "INSERT INTO barang (kode_barcode, nama_barang, id_kategori, satuan, stok_minimum) VALUES (?, ?, ?, ?, ?)",
      [d.kode_barcode, d.nama_barang, d.id_kategori, d.satuan, d.stok_minimum]
    );
    res.status(201).json({ data: { id_barang: r.insertId, ...d }, message: "Barang berhasil ditambahkan." });
  } catch (e) { next(e); }
});

router.put("/:id", requireRole("supervisor"), async (req, res, next) => {
  try {
    const id = idParam(req.params.id);
    const d = schema.parse(req.body ?? {});
    const [r] = await pool.query(
      "UPDATE barang SET kode_barcode = ?, nama_barang = ?, id_kategori = ?, satuan = ?, stok_minimum = ? WHERE id_barang = ?",
      [d.kode_barcode, d.nama_barang, d.id_kategori, d.satuan, d.stok_minimum, id]
    );
    if (!r.affectedRows) throw notFound("Barang");
    res.json({ message: "Barang berhasil diperbarui." });
  } catch (e) { next(e); }
});

router.delete("/:id", requireRole("supervisor"), async (req, res, next) => {
  try {
    const [r] = await pool.query("DELETE FROM barang WHERE id_barang = ?", [idParam(req.params.id)]);
    if (!r.affectedRows) throw notFound("Barang");
    res.json({ message: "Barang berhasil dihapus." });
  } catch (e) { next(e); }
});

module.exports = router;
