const express = require("express");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const { z } = require("zod");
const config = require("../config");
const { pool } = require("../db");
const { signToken, cookieOptions, requireAuth } = require("../middleware/auth");
const { AppError, badRequest } = require("../lib/errors");
const { teks } = require("../lib/util");

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === "test" ? 1000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // hanya percobaan gagal yang dihitung
  message: { message: "Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit." },
});

const loginSchema = z.object({
  username: teks("Nama pengguna", 50),
  password: z.string({ error: "Kata sandi wajib diisi." }).min(1, "Kata sandi wajib diisi.").max(200),
});

router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const { username, password } = loginSchema.parse(req.body ?? {});
    const [rows] = await pool.query("SELECT * FROM pengguna WHERE username = ?", [username.toLowerCase()]);
    const u = rows[0];
    const ok = u && (await bcrypt.compare(password, u.password_hash));
    if (!ok) throw new AppError(401, "Nama pengguna atau kata sandi salah.");
    if (!u.status_aktif) throw new AppError(403, "Akun Anda dinonaktifkan. Hubungi supervisor gudang.");
    res.cookie(config.cookieName, signToken(u), { ...cookieOptions(), secure: req.secure });
    res.json({ user: { id: u.id_pengguna, nama: u.nama, username: u.username, peran: u.peran } });
  } catch (e) { next(e); }
});

router.post("/logout", (req, res) => {
  res.clearCookie(config.cookieName, { path: "/" });
  res.json({ message: "Anda telah keluar." });
});

router.get("/me", requireAuth, (req, res) => res.json({ user: req.user }));

const pwSchema = z.object({
  lama: z.string({ error: "Kata sandi lama wajib diisi." }).min(1, "Kata sandi lama wajib diisi."),
  baru: teks("Kata sandi baru", 100, 8),
});

router.put("/password", requireAuth, async (req, res, next) => {
  try {
    const { lama, baru } = pwSchema.parse(req.body ?? {});
    const [rows] = await pool.query("SELECT password_hash FROM pengguna WHERE id_pengguna = ?", [req.user.id]);
    if (!(await bcrypt.compare(lama, rows[0].password_hash))) throw badRequest("Kata sandi lama tidak sesuai.", { lama: "Kata sandi lama tidak sesuai." });
    if (lama === baru) throw badRequest("Kata sandi baru harus berbeda.", { baru: "Kata sandi baru harus berbeda dari yang lama." });
    await pool.query("UPDATE pengguna SET password_hash = ? WHERE id_pengguna = ?", [await bcrypt.hash(baru, 10), req.user.id]);
    res.json({ message: "Kata sandi berhasil diubah." });
  } catch (e) { next(e); }
});

module.exports = router;
