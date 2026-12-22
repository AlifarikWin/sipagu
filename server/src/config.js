const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const env = (k, d) => (process.env[k] === undefined || process.env[k] === "" ? d : process.env[k]);

const angkaAtauNull = (v) => (v === "" || Number.isNaN(Number(v)) ? null : Number(v));

const config = {
  port: Number(env("PORT", 3000)),
  httpsPort: Number(env("HTTPS_PORT", 3443)), // 0 = HTTPS dimatikan
  db: {
    host: env("DB_HOST", "127.0.0.1"),
    port: Number(env("DB_PORT", 3306)),
    user: env("DB_USER", "root"),
    password: env("DB_PASSWORD", ""),
    database: env("DB_NAME", "sipagu"),
  },
  jwtSecret: env("JWT_SECRET", ""),
  jwtExpiresHours: Number(env("JWT_EXPIRES_HOURS", 8)),
  cookieName: "sipagu_token",
  /** Ambang aturan peringatan (Tabel 2.12) dan target KPI (Tabel 2.11); dapat diatur lewat server/.env. */
  peringatan: {
    penempatanBatasMenit: Math.max(1, Number(env("PENEMPATAN_BATAS_MENIT", 60))),
    intervalCekDetik: Math.max(10, Number(env("PERINGATAN_INTERVAL_DETIK", 60))),
  },
  // Target KPI ditetapkan bersama pihak gudang (Subbab 2.5). Kosong = belum ditetapkan, tidak ditampilkan.
  target: {
    throughput_per_jam: angkaAtauNull(env("TARGET_THROUGHPUT_PER_JAM", "")),
    dock_to_stock_menit: angkaAtauNull(env("TARGET_DOCK_TO_STOCK_MENIT", "")),
    akurasi_picking: angkaAtauNull(env("TARGET_AKURASI_PICKING", "")),
    akurasi_persediaan: angkaAtauNull(env("TARGET_AKURASI_PERSEDIAAN", "")),
  },
  clientDist: path.join(__dirname, "..", "..", "client", "dist"),
};

if (!config.jwtSecret || config.jwtSecret.length < 32 || config.jwtSecret.startsWith("ganti-dengan")) {
  if (env("NODE_ENV", "") === "test") {
    config.jwtSecret = "kunci-uji-otomatis-sipagu-0123456789abcdef";
  } else {
    console.warn("[PERINGATAN] JWT_SECRET belum diatur atau terlalu pendek. Server memakai kunci sementara; sesi akan hilang setiap server dimulai ulang.");
    config.jwtSecret = require("crypto").randomBytes(48).toString("hex");
  }
}

module.exports = config;
