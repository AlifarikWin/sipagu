const express = require("express");
const { z } = require("zod");
const { pool } = require("../db");
const { requireRole } = require("../middleware/auth");
const { notFound, conflict, badRequest } = require("../lib/errors");
const { idParam, kodeSchema, teks, listQuery, like } = require("../lib/util");
const { broadcast } = require("../socket");
const { SELECT_AKT } = require("../lib/aktivitas");

const router = express.Router();
const createSchema = z.object({
  jenis: z.enum(["penerimaan", "pengiriman"], { error: "Jenis dokumen tidak valid." }),
  no_dokumen: kodeSchema("Nomor dokumen", 30),
  mitra: teks("Nama pemasok atau pelanggan", 100),
});

const SELECT = `SELECT d.*, p.nama AS pembuat, v.nama AS verifikator,
    (SELECT COUNT(*) FROM aktivitas a WHERE a.id_dokumen = d.id_dokumen) AS jumlah_aktivitas,
    (SELECT COALESCE(SUM(a.jumlah), 0) FROM aktivitas a WHERE a.id_dokumen = d.id_dokumen AND a.jenis_aktivitas IN ('penerimaan','pengiriman')) AS jumlah_unit
  FROM dokumen d JOIN pengguna p ON p.id_pengguna = d.id_pengguna LEFT JOIN pengguna v ON v.id_pengguna = d.id_verifikator`;

router.get("/", async (req, res, next) => {
  try {
    const { q, page, limit } = listQuery.parse(req.query);
    const where = [], args = [];
    if (["penerimaan", "pengiriman"].includes(req.query.jenis)) { where.push("d.jenis = ?"); args.push(req.query.jenis); }
    if (req.query.status === "terbuka") where.push("d.status IN ('draf','diproses')");
    else if (["draf", "diproses", "selesai", "terverifikasi"].includes(req.query.status)) { where.push("d.status = ?"); args.push(req.query.status); }
    if (q) { where.push("(d.no_dokumen LIKE ? OR d.mitra LIKE ?)"); args.push(like(q), like(q)); }
    if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.dari || "")) { where.push("d.tanggal >= ?"); args.push(`${req.query.dari} 00:00:00`); }
    if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.sampai || "")) { where.push("d.tanggal < DATE_ADD(?, INTERVAL 1 DAY)"); args.push(req.query.sampai); }
    const w = where.length ? " WHERE " + where.join(" AND ") : "";
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM dokumen d${w}`, args);
    const [rows] = await pool.query(`${SELECT}${w} ORDER BY d.tanggal DESC, d.id_dokumen DESC LIMIT ? OFFSET ?`, [...args, limit, (page - 1) * limit]);
    res.json({ data: rows, meta: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (e) { next(e); }
});

router.post("/", requireRole("operator", "supervisor"), async (req, res, next) => {
  try {
    const d = createSchema.parse(req.body ?? {});
    const [r] = await pool.query("INSERT INTO dokumen (no_dokumen, jenis, mitra, status, id_pengguna) VALUES (?, ?, ?, 'diproses', ?)",
      [d.no_dokumen, d.jenis, d.mitra, req.user.id]);
    const [rows] = await pool.query(`${SELECT} WHERE d.id_dokumen = ?`, [r.insertId]);
    broadcast("dokumen:status", rows[0], ["peran:supervisor", "peran:manajer"]);
    res.status(201).json({ data: rows[0], message: "Dokumen dibuat." });
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") return next(badRequest("Nomor dokumen sudah dipakai.", { no_dokumen: "Nomor dokumen sudah terdaftar. Pilih dari daftar dokumen yang sedang diproses." }));
    next(e);
  }
});

/** Operator menandai dokumen selesai dikerjakan (selanjutnya diverifikasi supervisor). */
router.patch("/:id/selesai", requireRole("operator", "supervisor"), async (req, res, next) => {
  try {
    const id = idParam(req.params.id);
    const [rows] = await pool.query(`${SELECT} WHERE d.id_dokumen = ?`, [id]);
    const d = rows[0];
    if (!d) throw notFound("Dokumen");
    if (!["draf", "diproses"].includes(d.status)) throw conflict(`Dokumen ${d.no_dokumen} sudah berstatus ${d.status}.`);
    if (d.jumlah_aktivitas === 0) throw badRequest("Dokumen belum memiliki aktivitas. Catat minimal satu barang sebelum menyelesaikan.");
    await pool.query("UPDATE dokumen SET status = 'selesai' WHERE id_dokumen = ?", [id]);
    broadcast("dokumen:status", { ...d, status: "selesai" }, ["peran:supervisor", "peran:manajer"]);
    res.json({ message: `Dokumen ${d.no_dokumen} ditandai selesai.` });
  } catch (e) { next(e); }
});

/** Rincian dokumen beserta seluruh aktivitas yang tercatat padanya. */
router.get("/:id", requireRole("supervisor", "manajer"), async (req, res, next) => {
  try {
    const id = idParam(req.params.id);
    const [rows] = await pool.query(`${SELECT} WHERE d.id_dokumen = ?`, [id]);
    if (!rows[0]) throw notFound("Dokumen");
    const [akt] = await pool.query(`${SELECT_AKT} WHERE a.id_dokumen = ? ORDER BY a.waktu, a.id_aktivitas`, [id]);
    res.json({ data: { ...rows[0], aktivitas: akt } });
  } catch (e) { next(e); }
});

/** KF-12: supervisor memverifikasi dokumen yang sudah selesai dikerjakan. */
router.patch("/:id/verifikasi", requireRole("supervisor"), async (req, res, next) => {
  try {
    const id = idParam(req.params.id);
    const [u] = await pool.query("UPDATE dokumen SET status = 'terverifikasi', id_verifikator = ? WHERE id_dokumen = ? AND status = 'selesai'", [req.user.id, id]);
    const [rows] = await pool.query(`${SELECT} WHERE d.id_dokumen = ?`, [id]);
    const d = rows[0];
    if (!d) throw notFound("Dokumen");
    if (!u.affectedRows) {
      if (d.status === "terverifikasi") throw conflict(`Dokumen ${d.no_dokumen} sudah diverifikasi oleh ${d.verifikator}.`);
      throw conflict(`Dokumen ${d.no_dokumen} belum selesai dikerjakan operator (status: ${d.status}), sehingga belum dapat diverifikasi.`);
    }
    broadcast("dokumen:status", d, ["peran:supervisor", "peran:manajer"]);
    res.json({ data: d, message: `Dokumen ${d.no_dokumen} terverifikasi.` });
  } catch (e) { next(e); }
});

module.exports = router;
