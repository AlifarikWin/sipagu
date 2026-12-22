const http = require("http");
const https = require("https");
const os = require("os");
const config = require("./config");
const app = require("./app");
const { pool } = require("./db");
const { initSocket } = require("./socket");
const { loadTls } = require("./lib/tls");
const { migrate } = require("../db/migrate");
const peringatan = require("./lib/peringatan");

function alamatJaringan() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
}

async function main() {
  const ips = alamatJaringan();
  const httpServer = http.createServer(app);
  const io = initSocket(httpServer);
  await new Promise((r) => httpServer.listen(config.port, r));

  let tlsInfo = null;
  if (config.httpsPort) {
    try {
      const tls = await loadTls(ips);
      const httpsServer = https.createServer({ cert: tls.cert, key: tls.key }, app);
      io.attach(httpsServer);
      await new Promise((r, j) => httpsServer.once("error", j).listen(config.httpsPort, r));
      tlsInfo = tls.sumber;
    } catch (e) {
      console.warn("[PERINGATAN] HTTPS tidak dapat dijalankan:", e.code || e.message);
    }
  }

  console.log(`\nSIPAGU berjalan`);
  console.log(`  Di laptop ini      : http://localhost:${config.port}`);
  if (tlsInfo) {
    console.log(`  Dari ponsel (HTTPS): ${ips.map((ip) => `https://${ip}:${config.httpsPort}`).join("  atau  ") || "(tidak ada jaringan)"}`);
    console.log(`  Sertifikat HTTPS   : ${tlsInfo === "mkcert" ? "mkcert (server/certs/cert.pem)" : "otomatis (peramban akan meminta konfirmasi sekali)"}`);
  }
  try {
    await pool.query("SELECT 1");
    await migrate(pool);
    peringatan.mulaiPenjadwal();
    console.log(`  Basis data         : terhubung (${config.db.database})`);
    console.log(`  Peringatan         : penempatan terlambat bila > ${config.peringatan.penempatanBatasMenit} menit di DOCK-IN\n`);
  } catch (e) {
    console.error("  Basis data         : GAGAL terhubung -", e.code || e.message);
    console.error("  Pastikan MySQL/MariaDB (XAMPP) berjalan, lalu jalankan: npm run db:init\n");
  }
}

main().catch((e) => { console.error("Server gagal dijalankan:", e.code === "EADDRINUSE" ? `port ${e.port} sudah dipakai program lain.` : e.message); process.exit(1); });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { pool.end().finally(() => process.exit(0)); });
