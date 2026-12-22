const mysql = require("mysql2/promise");
const config = require("./config");

const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: false,
  timezone: "local",
  decimalNumbers: true,
});

/**
 * Menyamakan zona waktu sesi MySQL dengan zona waktu Node.js agar NOW(), CURDATE(), dan HOUR()
 * konsisten dengan waktu yang ditampilkan, walaupun layanan MySQL berjalan dengan zona waktu berbeda.
 */
function offsetLokal() {
  const m = -new Date().getTimezoneOffset();
  const a = Math.abs(m);
  return `${m < 0 ? "-" : "+"}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}
pool.pool.on("connection", (conn) => { conn.query("SET time_zone = ?", [offsetLokal()]); });

/**
 * Menjalankan fungsi di dalam satu transaksi; rollback otomatis bila terjadi kesalahan.
 * Bila dua transaksi saling mengunci (deadlock), MySQL membatalkan salah satunya; transaksi itu diulang maksimal 3 kali.
 */
async function transaction(fn, percobaan = 1) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    if (err.code !== "ER_LOCK_DEADLOCK" || percobaan >= 3) throw err;
  } finally {
    conn.release();
  }
  return transaction(fn, percobaan + 1);
}

module.exports = { pool, transaction };
