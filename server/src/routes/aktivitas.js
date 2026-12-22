const express = require("express");
const { z } = require("zod");
const { pool } = require("../db");
const { requireRole } = require("../middleware/auth");
const { catat, koreksi, JENIS, SELECT_AKT } = require("../lib/aktivitas");
const peringatan = require("../lib/peringatan");
const { broadcast } = require("../socket");
const { listQuery, like, idParam } = require("../lib/util");

const router = express.Router();
const PEMANTAU = ["peran:supervisor", "peran:manajer"];

/** KF-05 s.d. KF-10: operator mencatat aktivitas; stok diperbarui lalu event disiarkan. */
router.post("/", requireRole("operator"), async (req, res, next) => {
  try {
    const hasil = await catat(req.body ?? {}, req.user.id);
    siarkan(hasil, [`pengguna:${req.user.id}`]);
    res.status(201).json({ data: hasil.aktivitas, stok: hasil.stok, message: "Aktivitas tersimpan." });
    // Aturan peringatan dievaluasi setelah aktivitas tersimpan, lalu hasilnya disiarkan (Gambar 2.3).
    peringatan.evaluasi(hasil.aktivitas).then(peringatan.siarkan).catch((e) => console.error("[peringatan]", e.message));
  } catch (e) { next(e); }
});

/** Penyesuaian (KNF-04): supervisor mengoreksi aktivitas yang salah tanpa mengubah catatan asalnya. */
router.post("/:id/koreksi", requireRole("supervisor"), async (req, res, next) => {
  try {
    const hasil = await koreksi(idParam(req.params.id), req.user.id);
    siarkan(hasil, [`pengguna:${req.user.id}`]);
    res.status(201).json({ data: hasil.aktivitas, stok: hasil.stok, message: "Koreksi tersimpan sebagai aktivitas penyesuaian." });
    peringatan.evaluasi(hasil.aktivitas).then(peringatan.siarkan).catch((e) => console.error("[peringatan]", e.message));
  } catch (e) { next(e); }
});

/** Event aktivitas:baru membawa waktu siar (milidetik) untuk pengukuran latensi (Subbab 4.3.4). */
function siarkan({ aktivitas, stok }, ruangTambahan = []) {
  broadcast("aktivitas:baru", { ...aktivitas, waktu_siar: new Date().toISOString() }, [...PEMANTAU, ...ruangTambahan]);
  broadcast("stok:berubah", { id_barang: aktivitas.id_barang, stok }, PEMANTAU);
}

const filterSchema = listQuery.extend({
  jenis: z.enum([...JENIS, "penyesuaian"]).optional().or(z.literal("").transform(() => undefined)),
  id_dokumen: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
  id_barang: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
  dari: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("").transform(() => undefined)),
  sampai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("").transform(() => undefined)),
  operator: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
  lokasi: z.string().trim().max(20).optional().default(""),
});

/** Daftar operator untuk filter jejak audit (Supervisor dan Manajer). */
router.get("/operator", requireRole("supervisor", "manajer"), async (_req, res, next) => {
  try {
    const [rows] = await pool.query("SELECT id_pengguna, nama FROM pengguna WHERE peran = 'operator' ORDER BY nama");
    res.json({ data: rows });
  } catch (e) { next(e); }
});

/** Jejak audit aktivitas. Operator hanya melihat riwayatnya sendiri. */
router.get("/", async (req, res, next) => {
  try {
    const f = filterSchema.parse(req.query);
    const where = [], args = [];
    if (req.user.peran === "operator") { where.push("a.id_pengguna = ?"); args.push(req.user.id); }
    else if (f.operator) { where.push("a.id_pengguna = ?"); args.push(f.operator); }
    if (f.jenis) { where.push("a.jenis_aktivitas = ?"); args.push(f.jenis); }
    if (f.id_dokumen) { where.push("a.id_dokumen = ?"); args.push(f.id_dokumen); }
    if (f.id_barang) { where.push("a.id_barang = ?"); args.push(f.id_barang); }
    if (f.dari) { where.push("a.waktu >= ?"); args.push(`${f.dari} 00:00:00`); }
    if (f.sampai) { where.push("a.waktu < DATE_ADD(?, INTERVAL 1 DAY)"); args.push(f.sampai); }
    if (f.q) { where.push("(b.kode_barcode LIKE ? OR b.nama_barang LIKE ? OR d.no_dokumen LIKE ?)"); args.push(like(f.q), like(f.q), like(f.q)); }
    if (f.lokasi) { where.push("(la.kode_lokasi = ? OR lt.kode_lokasi = ?)"); args.push(f.lokasi.toUpperCase(), f.lokasi.toUpperCase()); }
    const w = where.length ? " WHERE " + where.join(" AND ") : "";
    const FROM = `FROM aktivitas a JOIN barang b ON b.id_barang = a.id_barang
      LEFT JOIN lokasi la ON la.id_lokasi = a.id_lokasi_asal LEFT JOIN lokasi lt ON lt.id_lokasi = a.id_lokasi_tujuan
      LEFT JOIN dokumen d ON d.id_dokumen = a.id_dokumen`;
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${FROM}${w}`, args);
    const [rows] = await pool.query(`${SELECT_AKT}${w} ORDER BY a.waktu DESC, a.id_aktivitas DESC LIMIT ? OFFSET ?`, [...args, f.limit, (f.page - 1) * f.limit]);
    res.json({ data: rows, meta: { total, page: f.page, limit: f.limit, pages: Math.max(1, Math.ceil(total / f.limit)) } });
  } catch (e) { next(e); }
});

module.exports = router;
