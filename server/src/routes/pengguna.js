const express = require("express");
const bcrypt = require("bcryptjs");
const { z } = require("zod");
const { pool } = require("../db");
const { notFound, badRequest } = require("../lib/errors");
const { listQuery, idParam, like, teks } = require("../lib/util");

const router = express.Router(); // seluruh rute ini khusus supervisor (lihat app.js)
const PERAN = ["operator", "supervisor", "manajer"];

const usernameSchema = z.string({ error: "Nama pengguna wajib diisi." }).trim().toLowerCase()
  .min(3, "Nama pengguna minimal 3 karakter.").max(50, "Nama pengguna maksimal 50 karakter.")
  .regex(/^[a-z0-9._]+$/, "Nama pengguna hanya boleh huruf kecil, angka, titik, atau garis bawah.");
const peranSchema = z.enum(PERAN, { error: "Peran wajib dipilih." });
const passwordSchema = teks("Kata sandi", 100, 8);

const createSchema = z.object({ nama: teks("Nama", 100), username: usernameSchema, peran: peranSchema, password: passwordSchema });
const updateSchema = z.object({ nama: teks("Nama", 100), peran: peranSchema, status_aktif: z.boolean({ error: "Status tidak valid." }) });

router.get("/", async (req, res, next) => {
  try {
    const { q, page, limit } = listQuery.parse(req.query);
    const where = [], args = [];
    if (q) { where.push("(nama LIKE ? OR username LIKE ?)"); args.push(like(q), like(q)); }
    if (PERAN.includes(req.query.peran)) { where.push("peran = ?"); args.push(req.query.peran); }
    const w = where.length ? " WHERE " + where.join(" AND ") : "";
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM pengguna${w}`, args);
    const [rows] = await pool.query(
      `SELECT id_pengguna, nama, username, peran, status_aktif, dibuat_pada FROM pengguna${w}
        ORDER BY status_aktif DESC, FIELD(peran,'supervisor','manajer','operator'), nama LIMIT ? OFFSET ?`,
      [...args, limit, (page - 1) * limit]
    );
    res.json({ data: rows.map((r) => ({ ...r, status_aktif: !!r.status_aktif })), meta: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (e) { next(e); }
});

router.post("/", async (req, res, next) => {
  try {
    const d = createSchema.parse(req.body ?? {});
    const [r] = await pool.query(
      "INSERT INTO pengguna (nama, username, password_hash, peran) VALUES (?, ?, ?, ?)",
      [d.nama, d.username, await bcrypt.hash(d.password, 10), d.peran]
    );
    res.status(201).json({ data: { id_pengguna: r.insertId, nama: d.nama, username: d.username, peran: d.peran }, message: "Pengguna berhasil ditambahkan." });
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") return next(badRequest("Nama pengguna sudah dipakai.", { username: "Nama pengguna sudah dipakai, pilih yang lain." }));
    next(e);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    const id = idParam(req.params.id);
    const d = updateSchema.parse(req.body ?? {});
    const [rows] = await pool.query("SELECT * FROM pengguna WHERE id_pengguna = ?", [id]);
    const lama = rows[0];
    if (!lama) throw notFound("Pengguna");
    if (id === req.user.id && (d.peran !== lama.peran || !d.status_aktif))
      throw badRequest("Anda tidak dapat mengubah peran atau menonaktifkan akun sendiri.");
    if (lama.peran === "supervisor" && lama.status_aktif && (d.peran !== "supervisor" || !d.status_aktif)) {
      const [[{ n }]] = await pool.query("SELECT COUNT(*) AS n FROM pengguna WHERE peran = 'supervisor' AND status_aktif = 1");
      if (n <= 1) throw badRequest("Harus ada minimal satu supervisor yang aktif.");
    }
    await pool.query("UPDATE pengguna SET nama = ?, peran = ?, status_aktif = ? WHERE id_pengguna = ?", [d.nama, d.peran, d.status_aktif, id]);
    res.json({ message: "Data pengguna berhasil diperbarui." });
  } catch (e) { next(e); }
});

router.put("/:id/password", async (req, res, next) => {
  try {
    const id = idParam(req.params.id);
    const { password } = z.object({ password: passwordSchema }).parse(req.body ?? {});
    const [r] = await pool.query("UPDATE pengguna SET password_hash = ? WHERE id_pengguna = ?", [await bcrypt.hash(password, 10), id]);
    if (!r.affectedRows) throw notFound("Pengguna");
    res.json({ message: "Kata sandi pengguna berhasil diatur ulang." });
  } catch (e) { next(e); }
});

module.exports = router;
