const jwt = require("jsonwebtoken");
const config = require("../config");
const { pool } = require("../db");
const { AppError, forbidden } = require("../lib/errors");

function signToken(user) {
  return jwt.sign({ sub: user.id_pengguna, peran: user.peran }, config.jwtSecret, {
    expiresIn: `${config.jwtExpiresHours}h`,
  });
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: false, // diaktifkan otomatis saat akses HTTPS (lihat app.js)
    maxAge: config.jwtExpiresHours * 3600 * 1000,
    path: "/",
  };
}

async function loadUser(token) {
  const payload = jwt.verify(token, config.jwtSecret);
  const [rows] = await pool.query(
    "SELECT id_pengguna, nama, username, peran, status_aktif FROM pengguna WHERE id_pengguna = ?",
    [payload.sub]
  );
  const user = rows[0];
  if (!user || !user.status_aktif) return null;
  return { id: user.id_pengguna, nama: user.nama, username: user.username, peran: user.peran };
}

/** Wajib login. Pengguna yang dinonaktifkan langsung kehilangan akses. */
async function requireAuth(req, _res, next) {
  try {
    const token = req.cookies?.[config.cookieName];
    if (!token) throw new AppError(401, "Sesi Anda telah berakhir. Silakan masuk kembali.");
    const user = await loadUser(token).catch((e) => {
      if (e.name === "TokenExpiredError" || e.name === "JsonWebTokenError") return null;
      throw e;
    });
    if (!user) throw new AppError(401, "Sesi Anda telah berakhir. Silakan masuk kembali.");
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

/** Membatasi akses berdasarkan peran (RBAC). */
const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.peran) ? next() : next(forbidden());

module.exports = { signToken, cookieOptions, requireAuth, requireRole, loadUser };
