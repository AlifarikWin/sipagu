const express = require("express");
const { z } = require("zod");
const { pool } = require("../db");
const config = require("../config");
const { requireRole } = require("../middleware/auth");
const { notFound } = require("../lib/errors");
const { listQuery, idParam } = require("../lib/util");
const { SELECT_AKT } = require("../lib/aktivitas");
const P = require("../lib/peringatan");

const router = express.Router();
const filter = listQuery.extend({
  status: z.enum(["baru", "selesai"]).optional().or(z.literal("").transform(() => undefined)),
  jenis: z.enum(P.JENIS).optional().or(z.literal("").transform(() => undefined)),
});

/** Daftar peringatan. Manajer hanya menerima peringatan selisih stock opname (Tabel 2.12). */
router.get("/", async (req, res, next) => {
  try {
    const f = filter.parse(req.query);
    const boleh = P.jenisUntuk(req.user.peran);
    const where = ["pr.jenis IN (?)"], args = [boleh];
    if (f.status) { where.push("pr.status = ?"); args.push(f.status); }
    if (f.jenis) { where.push("pr.jenis = ?"); args.push(f.jenis); }
    const w = " WHERE " + where.join(" AND ");
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM peringatan pr${w}`, args);
    const [rows] = await pool.query(
      `${P.SELECT_PER}${w} ORDER BY pr.status = 'baru' DESC, FIELD(pr.tingkat, 'tinggi', 'sedang', 'info'), pr.dibuat_pada DESC, pr.id_peringatan DESC LIMIT ? OFFSET ?`,
      [...args, f.limit, (f.page - 1) * f.limit]);
    const [hitung] = await pool.query("SELECT jenis, COUNT(*) AS n FROM peringatan WHERE status = 'baru' AND jenis IN (?) GROUP BY jenis", [boleh]);
    const aktif = Object.fromEntries(boleh.map((j) => [j, 0]));
    for (const h of hitung) aktif[h.jenis] = Number(h.n);
    res.json({
      data: rows,
      meta: { total, page: f.page, limit: f.limit, pages: Math.max(1, Math.ceil(total / f.limit)) },
      aktif, aturan: { penempatan_batas_menit: config.peringatan.penempatanBatasMenit },
    });
  } catch (e) { next(e); }
});

/** Rincian peringatan beserta riwayat aktivitas terkait 7 hari terakhir (Gambar 3.11). */
router.get("/:id", async (req, res, next) => {
  try {
    const p = await P.ambil(idParam(req.params.id));
    if (!p || !P.jenisUntuk(req.user.peran).includes(p.jenis)) throw notFound("Peringatan");
    const akhir = new Date(Math.max(Date.now(), new Date(p.dibuat_pada).getTime()));
    const awal = new Date(new Date(p.dibuat_pada).getTime() - 7 * 864e5);
    let where, args, judul;
    if (p.jenis === "selisih_opname" && p.kode_lokasi) {
      where = "(la.kode_lokasi = ? OR lt.kode_lokasi = ?)"; args = [p.kode_lokasi, p.kode_lokasi];
      judul = `Riwayat aktivitas lokasi ${p.kode_lokasi} (7 hari)`;
    } else if (p.jenis === "penempatan_terlambat") {
      where = "a.id_barang = ? AND (la.kode_lokasi = 'DOCK-IN' OR lt.kode_lokasi = 'DOCK-IN')"; args = [p.id_barang];
      judul = "Riwayat barang di DOCK-IN (7 hari)";
    } else {
      where = "a.id_barang = ?"; args = [p.id_barang];
      judul = "Riwayat aktivitas barang (7 hari)";
    }
    const [riwayat] = await pool.query(`${SELECT_AKT} WHERE ${where} AND a.waktu >= ? AND a.waktu <= ? ORDER BY a.waktu DESC, a.id_aktivitas DESC LIMIT 50`,
      [...args, awal, akhir]);
    const [stok] = p.id_barang ? await pool.query(
      `SELECT l.kode_lokasi, l.zona, s.jumlah FROM stok s JOIN lokasi l ON l.id_lokasi = s.id_lokasi
        WHERE s.id_barang = ? AND s.jumlah > 0 ORDER BY FIELD(l.kode_lokasi, 'DOCK-OUT', 'DOCK-IN') DESC, l.kode_lokasi`, [p.id_barang]) : [[]];
    res.json({ data: { ...p, riwayat, judul_riwayat: judul, stok_sekarang: stok } });
  } catch (e) { next(e); }
});

/** Tindak lanjut peringatan: catatan penanganan lalu ditandai selesai (Gambar 2.6). */
router.patch("/:id", requireRole("supervisor"), async (req, res, next) => {
  try {
    const p = await P.tangani(idParam(req.params.id), req.body?.catatan, req.user.id);
    res.json({ data: p, message: "Peringatan ditandai selesai." });
  } catch (e) { next(e); }
});

module.exports = router;
