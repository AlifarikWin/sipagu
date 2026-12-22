const express = require("express");
const { z } = require("zod");
const { pool } = require("../db");
const { requireRole } = require("../middleware/auth");
const { notFound, badRequest } = require("../lib/errors");
const { listQuery, idParam, like, kodeSchema, teks, bilangan } = require("../lib/util");

const router = express.Router();
/** Lokasi khusus area penerimaan dan pengiriman (Subbab 2.3.2) */
const KHUSUS = ["DOCK-IN", "DOCK-OUT"];

const schema = z.object({
  kode_lokasi: kodeSchema("Kode lokasi", 20),
  zona: teks("Zona", 20),
  rak: teks("Rak", 20),
  kapasitas: bilangan("Kapasitas"),
});

const SELECT = `SELECT l.*, COALESCE((SELECT SUM(s.jumlah) FROM stok s WHERE s.id_lokasi = l.id_lokasi), 0) AS terisi FROM lokasi l`;

router.get("/", async (req, res, next) => {
  try {
    const { q, page, limit } = listQuery.parse(req.query);
    const zona = (req.query.zona || "").toString().trim();
    const where = [], args = [];
    if (q) { where.push("(l.kode_lokasi LIKE ? OR l.rak LIKE ?)"); args.push(like(q), like(q)); }
    if (zona) { where.push("l.zona = ?"); args.push(zona); }
    const w = where.length ? " WHERE " + where.join(" AND ") : "";
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM lokasi l${w}`, args);
    const [rows] = await pool.query(
      `${SELECT}${w} ORDER BY FIELD(l.kode_lokasi, 'DOCK-OUT', 'DOCK-IN') DESC, l.zona, l.kode_lokasi LIMIT ? OFFSET ?`,
      [...args, limit, (page - 1) * limit]
    );
    res.json({ data: rows.map((r) => ({ ...r, khusus: KHUSUS.includes(r.kode_lokasi) })), meta: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (e) { next(e); }
});

router.get("/zona", async (_req, res, next) => {
  try {
    const [rows] = await pool.query("SELECT DISTINCT zona FROM lokasi ORDER BY zona");
    res.json({ data: rows.map((r) => r.zona) });
  } catch (e) { next(e); }
});

/** Mencari lokasi berdasarkan kode hasil pemindaian */
router.get("/kode/:kode", async (req, res, next) => {
  try {
    const [rows] = await pool.query(`${SELECT} WHERE l.kode_lokasi = ?`, [String(req.params.kode).trim().toUpperCase()]);
    if (!rows[0]) throw notFound(`Lokasi dengan kode ${req.params.kode}`);
    res.json({ data: { ...rows[0], khusus: KHUSUS.includes(rows[0].kode_lokasi) } });
  } catch (e) { next(e); }
});

router.post("/", requireRole("supervisor"), async (req, res, next) => {
  try {
    const d = schema.parse(req.body ?? {});
    const [r] = await pool.query("INSERT INTO lokasi (kode_lokasi, zona, rak, kapasitas) VALUES (?, ?, ?, ?)", [d.kode_lokasi, d.zona, d.rak, d.kapasitas]);
    res.status(201).json({ data: { id_lokasi: r.insertId, ...d }, message: "Lokasi berhasil ditambahkan." });
  } catch (e) { next(e); }
});

async function getLokasi(id) {
  const [rows] = await pool.query("SELECT * FROM lokasi WHERE id_lokasi = ?", [id]);
  if (!rows[0]) throw notFound("Lokasi");
  return rows[0];
}

router.put("/:id", requireRole("supervisor"), async (req, res, next) => {
  try {
    const id = idParam(req.params.id);
    const d = schema.parse(req.body ?? {});
    const lama = await getLokasi(id);
    if (KHUSUS.includes(lama.kode_lokasi) && d.kode_lokasi !== lama.kode_lokasi)
      throw badRequest("Kode lokasi khusus tidak dapat diubah.", { kode_lokasi: "Kode DOCK-IN dan DOCK-OUT dipakai sistem dan tidak dapat diubah." });
    await pool.query("UPDATE lokasi SET kode_lokasi = ?, zona = ?, rak = ?, kapasitas = ? WHERE id_lokasi = ?", [d.kode_lokasi, d.zona, d.rak, d.kapasitas, id]);
    res.json({ message: "Lokasi berhasil diperbarui." });
  } catch (e) { next(e); }
});

router.delete("/:id", requireRole("supervisor"), async (req, res, next) => {
  try {
    const id = idParam(req.params.id);
    const lama = await getLokasi(id);
    if (KHUSUS.includes(lama.kode_lokasi)) throw badRequest("Lokasi DOCK-IN dan DOCK-OUT dipakai sistem dan tidak dapat dihapus.");
    await pool.query("DELETE FROM lokasi WHERE id_lokasi = ?", [id]);
    res.json({ message: "Lokasi berhasil dihapus." });
  } catch (e) { next(e); }
});

module.exports = router;
