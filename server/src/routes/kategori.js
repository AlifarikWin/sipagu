const express = require("express");
const { z } = require("zod");
const { pool } = require("../db");
const { requireRole } = require("../middleware/auth");
const { notFound } = require("../lib/errors");
const { idParam, teks } = require("../lib/util");

const router = express.Router();
const schema = z.object({ nama_kategori: teks("Nama kategori", 50) });

router.get("/", async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT k.id_kategori, k.nama_kategori, COUNT(b.id_barang) AS jumlah_barang
         FROM kategori k LEFT JOIN barang b ON b.id_kategori = k.id_kategori
        GROUP BY k.id_kategori ORDER BY k.nama_kategori`
    );
    res.json({ data: rows });
  } catch (e) { next(e); }
});

router.post("/", requireRole("supervisor"), async (req, res, next) => {
  try {
    const d = schema.parse(req.body ?? {});
    const [r] = await pool.query("INSERT INTO kategori (nama_kategori) VALUES (?)", [d.nama_kategori]);
    res.status(201).json({ data: { id_kategori: r.insertId, ...d }, message: "Kategori berhasil ditambahkan." });
  } catch (e) { next(e); }
});

router.put("/:id", requireRole("supervisor"), async (req, res, next) => {
  try {
    const id = idParam(req.params.id);
    const d = schema.parse(req.body ?? {});
    const [r] = await pool.query("UPDATE kategori SET nama_kategori = ? WHERE id_kategori = ?", [d.nama_kategori, id]);
    if (!r.affectedRows) throw notFound("Kategori");
    res.json({ message: "Kategori berhasil diperbarui." });
  } catch (e) { next(e); }
});

router.delete("/:id", requireRole("supervisor"), async (req, res, next) => {
  try {
    const id = idParam(req.params.id);
    const [r] = await pool.query("DELETE FROM kategori WHERE id_kategori = ?", [id]);
    if (!r.affectedRows) throw notFound("Kategori");
    res.json({ message: "Kategori berhasil dihapus." });
  } catch (e) { next(e); }
});

module.exports = router;
