/**
 * Menyiapkan basis data SIPAGU: membuat database, tabel, dan data awal (data simulasi).
 *   npm run db:init            -> membuat yang belum ada (aman dijalankan berulang)
 *   npm run db:init -- --reset -> MENGHAPUS seluruh data lalu membuat ulang dari awal
 */
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const config = require("../src/config");
const { migrate } = require("./migrate");

const reset = process.argv.includes("--reset");

const KATEGORI = ["Bahan Pokok", "Makanan Ringan", "Minuman", "Kebersihan", "Perawatan Diri"];
const BARANG = [
  ["BRG-0001", "Beras Premium 5 kg", "Bahan Pokok", "karung", 20],
  ["BRG-0002", "Minyak Goreng 1 L", "Bahan Pokok", "karton", 15],
  ["BRG-0003", "Gula Pasir 1 kg", "Bahan Pokok", "karton", 15],
  ["BRG-0004", "Tepung Terigu 1 kg", "Bahan Pokok", "karton", 10],
  ["BRG-0005", "Biskuit Kelapa 200 g", "Makanan Ringan", "karton", 12],
  ["BRG-0006", "Keripik Kentang 68 g", "Makanan Ringan", "karton", 10],
  ["BRG-0007", "Air Mineral 600 ml", "Minuman", "karton", 30],
  ["BRG-0008", "Teh Kotak 250 ml", "Minuman", "karton", 20],
  ["BRG-0009", "Sabun Cuci Piring 800 ml", "Kebersihan", "karton", 10],
  ["BRG-0010", "Deterjen Bubuk 900 g", "Kebersihan", "karton", 10],
  ["BRG-0011", "Sabun Mandi 85 g", "Perawatan Diri", "karton", 8],
  ["BRG-0012", "Pasta Gigi 190 g", "Perawatan Diri", "karton", 8],
];
const PENGGUNA = [
  ["Dimas Pratama", "supervisor", "supervisor", "Supervisor123"],
  ["Ayu Lestari", "manajer", "manajer", "Manajer123"],
  ["Budi Santoso", "operator1", "operator", "Operator123"],
  ["Sari Wulandari", "operator2", "operator", "Operator123"],
];

async function main() {
  const { database, ...conn } = config.db;
  if (!/^[A-Za-z0-9_]+$/.test(database)) throw new Error("DB_NAME hanya boleh huruf, angka, dan garis bawah.");
  const c = await mysql.createConnection({ ...conn, multipleStatements: true });
  if (reset) {
    console.log(`Menghapus basis data "${database}" ...`);
    await c.query(`DROP DATABASE IF EXISTS \`${database}\``);
  }
  await c.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await c.query(`USE \`${database}\``);
  await c.query(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
  await migrate(c);
  console.log("Tabel siap.");

  const [[{ n }]] = await c.query("SELECT COUNT(*) AS n FROM pengguna");
  if (n > 0) {
    console.log("Data awal sudah ada, tidak diubah. (Gunakan --reset untuk mengulang dari awal.)");
    await c.end();
    return;
  }
  for (const k of KATEGORI) await c.query("INSERT INTO kategori (nama_kategori) VALUES (?)", [k]);
  const [kat] = await c.query("SELECT id_kategori, nama_kategori FROM kategori");
  const idKat = Object.fromEntries(kat.map((k) => [k.nama_kategori, k.id_kategori]));
  for (const [kode, nama, k, satuan, min] of BARANG)
    await c.query("INSERT INTO barang (kode_barcode, nama_barang, id_kategori, satuan, stok_minimum) VALUES (?, ?, ?, ?, ?)", [kode, nama, idKat[k], satuan, min]);
  await c.query("INSERT INTO lokasi (kode_lokasi, zona, rak, kapasitas) VALUES ('DOCK-IN', 'DOCK', 'Area Penerimaan', 0), ('DOCK-OUT', 'DOCK', 'Area Pengiriman', 0)");
  for (const z of ["A", "B", "C"])
    for (let r = 1; r <= 3; r++)
      for (let t = 1; t <= 2; t++) {
        const rak = String(r).padStart(2, "0");
        await c.query("INSERT INTO lokasi (kode_lokasi, zona, rak, kapasitas) VALUES (?, ?, ?, ?)", [`${z}-${rak}-${t}`, z, `Rak ${rak} tingkat ${t}`, 100]);
      }
  for (const [nama, username, peran, pw] of PENGGUNA)
    await c.query("INSERT INTO pengguna (nama, username, password_hash, peran) VALUES (?, ?, ?, ?)", [nama, username, await bcrypt.hash(pw, 10), peran]);
  console.log("Data awal (simulasi) berhasil dibuat.\n");
  console.log("Akun awal (segera ganti kata sandinya melalui menu Profil):");
  for (const [, u, peran, pw] of PENGGUNA) console.log(`  ${peran.padEnd(11)} ${u.padEnd(11)} ${pw}`);
  await c.end();
}

main().catch((e) => {
  console.error("\nGagal menyiapkan basis data:", e.code || "", e.message);
  if (e.code === "ECONNREFUSED") console.error("MySQL/MariaDB belum berjalan. Jalankan MySQL di XAMPP Control Panel terlebih dahulu.");
  if (String(e.code).startsWith("ER_ACCESS_DENIED")) console.error("Periksa DB_USER dan DB_PASSWORD pada berkas server/.env.");
  process.exit(1);
});
