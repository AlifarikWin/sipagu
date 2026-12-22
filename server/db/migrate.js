/**
 * Migrasi ringan dan idempoten: menambahkan kolom yang muncul setelah Tahap 1 pada basis data lama,
 * sehingga data yang sudah ada tidak perlu dihapus. Aman dijalankan berulang kali.
 */
const KOLOM = [
  ["peringatan", "id_aktivitas", "BIGINT NULL AFTER id_dokumen"],
  ["peringatan", "catatan", "VARCHAR(255) NULL AFTER ditangani_oleh"],
  ["peringatan", "ditangani_pada", "DATETIME NULL AFTER catatan"],
];
const FK = [["peringatan", "fk_per_aktivitas", "FOREIGN KEY (id_aktivitas) REFERENCES aktivitas(id_aktivitas)"]];
const INDEKS = [["aktivitas", "ix_akt_barang_waktu", "(id_barang, waktu)"]];

async function migrate(conn) {
  const [[{ db }]] = await conn.query("SELECT DATABASE() AS db");
  const ada = async (sql, args) => (await conn.query(sql, [db, ...args]))[0].length > 0;
  for (const [t, c, def] of KOLOM)
    if (!(await ada("SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?", [t, c])))
      await conn.query(`ALTER TABLE \`${t}\` ADD COLUMN \`${c}\` ${def}`);
  for (const [t, n, def] of FK)
    if (!(await ada("SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?", [t, n])))
      await conn.query(`ALTER TABLE \`${t}\` ADD CONSTRAINT \`${n}\` ${def}`);
  for (const [t, n, def] of INDEKS)
    if (!(await ada("SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?", [t, n])))
      await conn.query(`ALTER TABLE \`${t}\` ADD INDEX \`${n}\` ${def}`);
}

module.exports = { migrate };
