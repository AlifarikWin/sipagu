const fs = require("fs");
const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const config = require("./config");
const { pool } = require("./db");
const { requireAuth, requireRole } = require("./middleware/auth");
const { errorHandler } = require("./middleware/error");

const app = express();
app.set("trust proxy", "loopback");
app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      "connect-src": ["'self'", "ws:", "wss:"],
      "img-src": ["'self'", "data:", "blob:"],
      "upgrade-insecure-requests": null, // agar tetap dapat diakses lewat http di jaringan lokal
    },
  },
  crossOriginEmbedderPolicy: false,
  hsts: false, // sertifikat lokal; HSTS akan mengunci peramban ke HTTPS
}));
app.use(express.json({ limit: "200kb" }));
app.use(cookieParser());

// ---------- API ----------
app.get("/api/kesehatan", async (_req, res) => {
  try { await pool.query("SELECT 1"); res.json({ status: "ok", basis_data: "terhubung" }); }
  catch { res.status(503).json({ status: "gagal", basis_data: "tidak terhubung" }); }
});
app.use("/api/auth", require("./routes/auth"));
app.use("/api/ringkasan", requireAuth, require("./routes/ringkasan"));
app.use("/api/kategori", requireAuth, require("./routes/kategori"));
app.use("/api/barang", requireAuth, require("./routes/barang"));
app.use("/api/lokasi", requireAuth, require("./routes/lokasi"));
app.use("/api/aktivitas", requireAuth, require("./routes/aktivitas"));
app.use("/api/stok", requireAuth, require("./routes/stok"));
app.use("/api/dokumen", requireAuth, require("./routes/dokumen"));
app.use("/api/dashboard", requireAuth, requireRole("supervisor", "manajer"), require("./routes/dashboard"));
app.use("/api/peringatan", requireAuth, requireRole("supervisor", "manajer"), require("./routes/peringatan"));
app.use("/api/kpi", requireAuth, requireRole("manajer"), require("./routes/kpi"));
app.use("/api/laporan", requireAuth, requireRole("manajer"), require("./routes/laporan"));
app.use("/api/pengguna", requireAuth, requireRole("supervisor"), require("./routes/pengguna"));
app.use("/api", (_req, res) => res.status(404).json({ message: "Alamat API tidak ditemukan." }));

// ---------- Antarmuka (hasil build React) ----------
if (fs.existsSync(path.join(config.clientDist, "index.html"))) {
  app.use(express.static(config.clientDist, { index: false, maxAge: "1h" }));
  app.get("*", (_req, res) => res.sendFile(path.join(config.clientDist, "index.html")));
} else {
  app.get("/", (_req, res) => res.type("text").send("Server SIPAGU berjalan. Antarmuka belum di-build: jalankan \"npm run build\" atau gunakan \"npm run dev\"."));
}

app.use(errorHandler);
module.exports = app;
