/**
 * Logika inti pencatatan aktivitas (Subbab 2.3, Tabel 2.2).
 * Setiap aktivitas = perpindahan sejumlah barang dari lokasi asal ke lokasi tujuan.
 * Pencatatan aktivitas dan pembaruan stok dijalankan dalam satu transaksi (KNF-03).
 */
const { z } = require("zod");
const { transaction, pool } = require("../db");
const { badRequest, notFound, conflict } = require("./errors");
const { kodeSchema } = require("./util");

const DOCK_IN = "DOCK-IN";
const DOCK_OUT = "DOCK-OUT";
const JENIS = ["penerimaan", "penempatan", "pengambilan", "pengiriman", "mutasi", "opname"];

/** Aturan tiap jenis: dari mana dan ke mana barang berpindah, serta jenis dokumen yang wajib dirujuk. */
const ATURAN = {
  penerimaan: { asal: null, tujuan: DOCK_IN, dokumen: "penerimaan" },
  penempatan: { asal: DOCK_IN, tujuan: "rak", dokumen: null },
  pengambilan: { asal: "rak", tujuan: DOCK_OUT, dokumen: "pengiriman" },
  pengiriman: { asal: DOCK_OUT, tujuan: null, dokumen: "pengiriman" },
  mutasi: { asal: "rak", tujuan: "rak", dokumen: null },
  opname: { lokasi: "rak", dokumen: null },
};

const inputSchema = z.object({
  jenis_aktivitas: z.enum(JENIS, { error: "Jenis aktivitas tidak dikenal." }),
  kode_barang: kodeSchema("Kode barang", 50),
  kode_lokasi_asal: kodeSchema("Lokasi asal", 20).optional(),
  kode_lokasi_tujuan: kodeSchema("Lokasi tujuan", 20).optional(),
  kode_lokasi: kodeSchema("Lokasi", 20).optional(),
  jumlah: z.coerce.number({ error: "Jumlah harus berupa angka." }).int("Jumlah harus bilangan bulat.")
    .min(0, "Jumlah tidak boleh negatif.").max(100000, "Jumlah terlalu besar."),
  id_dokumen: z.coerce.number().int().positive().optional().nullable(),
});

async function cariBarang(conn, kode) {
  const [r] = await conn.query("SELECT id_barang, kode_barcode, nama_barang, satuan FROM barang WHERE kode_barcode = ?", [kode]);
  if (!r[0]) throw badRequest(`Barang dengan kode ${kode} tidak terdaftar.`, { kode_barang: "Kode barang tidak terdaftar." });
  return r[0];
}
async function cariLokasi(conn, kode, field) {
  const [r] = await conn.query("SELECT id_lokasi, kode_lokasi, zona, kapasitas FROM lokasi WHERE kode_lokasi = ?", [kode]);
  if (!r[0]) throw badRequest(`Lokasi dengan kode ${kode} tidak terdaftar.`, { [field]: "Kode lokasi tidak terdaftar." });
  return r[0];
}
function wajibRak(lok, field, label) {
  if ([DOCK_IN, DOCK_OUT].includes(lok.kode_lokasi))
    throw badRequest(`${label} harus berupa rak, bukan ${lok.kode_lokasi}.`, { [field]: `${label} harus berupa rak penyimpanan.` });
}

/** Mengunci baris stok (dibuat bila belum ada) lalu mengembalikan jumlahnya. */
async function kunciStok(conn, idBarang, idLokasi) {
  await conn.query("INSERT INTO stok (id_barang, id_lokasi, jumlah) VALUES (?, ?, 0) ON DUPLICATE KEY UPDATE id_stok = id_stok", [idBarang, idLokasi]);
  const [r] = await conn.query("SELECT jumlah FROM stok WHERE id_barang = ? AND id_lokasi = ? FOR UPDATE", [idBarang, idLokasi]);
  return r[0].jumlah;
}
async function totalDiLokasi(conn, idLokasi) {
  const [r] = await conn.query("SELECT COALESCE(SUM(jumlah), 0) AS n FROM stok WHERE id_lokasi = ? FOR UPDATE", [idLokasi]);
  return Number(r[0].n);
}
async function ubahStok(conn, idBarang, idLokasi, delta) {
  await conn.query("UPDATE stok SET jumlah = jumlah + ? WHERE id_barang = ? AND id_lokasi = ?", [delta, idBarang, idLokasi]);
}

async function cekDokumen(conn, idDokumen, jenisDok) {
  if (!idDokumen) throw badRequest("Pilih dokumen terlebih dahulu.", { id_dokumen: `Dokumen ${jenisDok} wajib dipilih.` });
  const [r] = await conn.query("SELECT id_dokumen, no_dokumen, jenis, status FROM dokumen WHERE id_dokumen = ? FOR UPDATE", [idDokumen]);
  const d = r[0];
  if (!d) throw notFound("Dokumen");
  if (d.jenis !== jenisDok) throw badRequest(`Dokumen ${d.no_dokumen} bukan dokumen ${jenisDok}.`);
  if (!["draf", "diproses"].includes(d.status)) throw conflict(`Dokumen ${d.no_dokumen} sudah ditutup (status: ${d.status}).`);
  if (d.status === "draf") await conn.query("UPDATE dokumen SET status = 'diproses' WHERE id_dokumen = ?", [idDokumen]);
  return d;
}

const kurang = (tersedia, satuan, lokasi) =>
  conflict(`Stok tidak mencukupi. Tersedia ${tersedia} ${satuan} di ${lokasi}.`);

/**
 * Mencatat satu aktivitas. Mengembalikan aktivitas tersimpan beserta stok yang berubah.
 */
async function catat(input, userId, opts = {}) {
  const d = inputSchema.parse(input);
  const aturan = ATURAN[d.jenis_aktivitas];
  if (d.jenis_aktivitas !== "opname" && d.jumlah < 1)
    throw badRequest("Jumlah minimal 1.", { jumlah: "Jumlah minimal 1." });

  return transaction(async (conn) => {
    const barang = await cariBarang(conn, d.kode_barang);
    let asal = null, tujuan = null, jumlahSistem = null, dokumen = null;
    const berubah = [];

    if (aturan.dokumen) dokumen = await cekDokumen(conn, d.id_dokumen, aturan.dokumen);

    if (d.jenis_aktivitas === "opname") {
      if (!d.kode_lokasi) throw badRequest("Pindai label lokasi terlebih dahulu.", { kode_lokasi: "Lokasi wajib dipindai." });
      tujuan = await cariLokasi(conn, d.kode_lokasi, "kode_lokasi");
      wajibRak(tujuan, "kode_lokasi", "Lokasi stock opname");
      jumlahSistem = await kunciStok(conn, barang.id_barang, tujuan.id_lokasi);
      await ubahStok(conn, barang.id_barang, tujuan.id_lokasi, d.jumlah - jumlahSistem);
      berubah.push(tujuan);
    } else {
      // lokasi asal
      if (aturan.asal === "rak") {
        if (!d.kode_lokasi_asal) throw badRequest("Pindai label rak asal terlebih dahulu.", { kode_lokasi_asal: "Rak asal wajib dipindai." });
        asal = await cariLokasi(conn, d.kode_lokasi_asal, "kode_lokasi_asal");
        wajibRak(asal, "kode_lokasi_asal", "Lokasi asal");
      } else if (aturan.asal) asal = await cariLokasi(conn, aturan.asal, "kode_lokasi_asal");
      // lokasi tujuan
      if (aturan.tujuan === "rak") {
        if (!d.kode_lokasi_tujuan) throw badRequest("Pindai label rak tujuan terlebih dahulu.", { kode_lokasi_tujuan: "Rak tujuan wajib dipindai." });
        tujuan = await cariLokasi(conn, d.kode_lokasi_tujuan, "kode_lokasi_tujuan");
        wajibRak(tujuan, "kode_lokasi_tujuan", "Lokasi tujuan");
      } else if (aturan.tujuan) tujuan = await cariLokasi(conn, aturan.tujuan, "kode_lokasi_tujuan");
      if (asal && tujuan && asal.id_lokasi === tujuan.id_lokasi)
        throw badRequest("Lokasi asal dan tujuan tidak boleh sama.", { kode_lokasi_tujuan: "Pilih rak tujuan yang berbeda." });

      // baris rak tujuan dikunci lebih dahulu agar pemeriksaan kapasitas tidak didahului operator lain
      if (aturan.tujuan === "rak") await conn.query("SELECT id_lokasi FROM lokasi WHERE id_lokasi = ? FOR UPDATE", [tujuan.id_lokasi]);
      // urutan penguncian tetap (id_lokasi kecil dahulu) untuk menghindari deadlock
      const kunci = [asal, tujuan].filter(Boolean).sort((a, b) => a.id_lokasi - b.id_lokasi);
      const saldo = {};
      for (const l of kunci) saldo[l.id_lokasi] = await kunciStok(conn, barang.id_barang, l.id_lokasi);

      if (asal && saldo[asal.id_lokasi] < d.jumlah) throw kurang(saldo[asal.id_lokasi], barang.satuan, asal.kode_lokasi);
      if (tujuan && tujuan.kapasitas > 0 && ![DOCK_IN, DOCK_OUT].includes(tujuan.kode_lokasi)) {
        const terisi = await totalDiLokasi(conn, tujuan.id_lokasi);
        if (terisi + d.jumlah > tujuan.kapasitas)
          throw conflict(`Kapasitas ${tujuan.kode_lokasi} tidak cukup. Terisi ${terisi} dari ${tujuan.kapasitas}, sisa ${Math.max(0, tujuan.kapasitas - terisi)}.`);
      }
      if (asal) { await ubahStok(conn, barang.id_barang, asal.id_lokasi, -d.jumlah); berubah.push(asal); }
      if (tujuan) { await ubahStok(conn, barang.id_barang, tujuan.id_lokasi, d.jumlah); berubah.push(tujuan); }
    }

    return simpan(conn, {
      id_dokumen: dokumen?.id_dokumen ?? null, id_barang: barang.id_barang, asal, tujuan, jenis: d.jenis_aktivitas,
      jumlah: d.jumlah, jumlah_sistem: jumlahSistem, ref: null, userId, waktu: opts.waktu, berubah,
    });
  });
}

/** Menyimpan baris aktivitas (append-only, KNF-04) lalu mengembalikan aktivitas dan stok terbaru. */
async function simpan(conn, a) {
  const kolom = ["id_dokumen", "id_barang", "id_lokasi_asal", "id_lokasi_tujuan", "jenis_aktivitas", "jumlah", "jumlah_sistem", "id_aktivitas_ref", "id_pengguna"];
  const nilai = [a.id_dokumen, a.id_barang, a.asal?.id_lokasi ?? null, a.tujuan?.id_lokasi ?? null, a.jenis, a.jumlah, a.jumlah_sistem, a.ref, a.userId];
  if (a.waktu) { kolom.push("waktu"); nilai.push(a.waktu); } // hanya dipakai pembuat data demo
  const [ins] = await conn.query(`INSERT INTO aktivitas (${kolom.join(", ")}) VALUES (${kolom.map(() => "?").join(", ")})`, nilai);
  const aktivitas = await ambilSatu(conn, ins.insertId);
  const [stok] = a.berubah.length
    ? await conn.query(
      `SELECT s.id_barang, s.id_lokasi, l.kode_lokasi, l.zona, s.jumlah FROM stok s JOIN lokasi l ON l.id_lokasi = s.id_lokasi
        WHERE s.id_barang = ? AND s.id_lokasi IN (?)`,
      [a.id_barang, a.berubah.map((l) => l.id_lokasi)])
    : [[]];
  return { aktivitas, stok };
}

/**
 * Aktivitas penyesuaian (Tabel 2.2, KNF-04): membalik pengaruh aktivitas yang salah tanpa mengubah
 * atau menghapus catatan asalnya. Setiap aktivitas hanya dapat dikoreksi satu kali.
 */
async function koreksi(idRef, userId, opts = {}) {
  return transaction(async (conn) => {
    const [r] = await conn.query(
      `SELECT a.*, la.kode_lokasi AS kode_asal, lt.kode_lokasi AS kode_tujuan, b.satuan
         FROM aktivitas a JOIN barang b ON b.id_barang = a.id_barang
         LEFT JOIN lokasi la ON la.id_lokasi = a.id_lokasi_asal LEFT JOIN lokasi lt ON lt.id_lokasi = a.id_lokasi_tujuan
        WHERE a.id_aktivitas = ? FOR UPDATE`, [idRef]);
    const o = r[0];
    if (!o) throw notFound("Aktivitas");
    if (o.jenis_aktivitas === "penyesuaian") throw badRequest("Aktivitas penyesuaian tidak dapat dikoreksi lagi.");
    const [sudah] = await conn.query("SELECT id_aktivitas FROM aktivitas WHERE id_aktivitas_ref = ? LIMIT 1 FOR UPDATE", [idRef]);
    if (sudah[0]) throw conflict("Aktivitas ini sudah pernah dikoreksi.");

    const lok = (id, kode) => (id ? { id_lokasi: id, kode_lokasi: kode } : null);
    let asal, tujuan, jumlah;
    if (o.jenis_aktivitas === "opname") {
      const selisih = o.jumlah - (o.jumlah_sistem ?? o.jumlah);
      if (selisih === 0) throw badRequest("Hasil stock opname ini tidak mengubah stok, sehingga tidak ada yang perlu dikoreksi.");
      const l = lok(o.id_lokasi_tujuan, o.kode_tujuan);
      [asal, tujuan, jumlah] = selisih > 0 ? [l, null, selisih] : [null, l, -selisih];
    } else {
      // kebalikan arah aktivitas asal
      asal = lok(o.id_lokasi_tujuan, o.kode_tujuan);
      tujuan = lok(o.id_lokasi_asal, o.kode_asal);
      jumlah = o.jumlah;
    }
    const kunci = [asal, tujuan].filter(Boolean).sort((a, b) => a.id_lokasi - b.id_lokasi);
    const saldo = {};
    for (const l of kunci) saldo[l.id_lokasi] = await kunciStok(conn, o.id_barang, l.id_lokasi);
    if (asal && saldo[asal.id_lokasi] < jumlah)
      throw conflict(`Koreksi tidak dapat dilakukan karena stok di ${asal.kode_lokasi} tinggal ${saldo[asal.id_lokasi]} ${o.satuan}, sedangkan yang harus dikembalikan ${jumlah}. Koreksi dahulu aktivitas lanjutan yang memakai barang tersebut.`);
    if (asal) await ubahStok(conn, o.id_barang, asal.id_lokasi, -jumlah);
    if (tujuan) await ubahStok(conn, o.id_barang, tujuan.id_lokasi, jumlah);
    return simpan(conn, {
      id_dokumen: o.id_dokumen, id_barang: o.id_barang, asal, tujuan, jenis: "penyesuaian", jumlah, jumlah_sistem: null,
      ref: o.id_aktivitas, userId, waktu: opts.waktu, berubah: kunci,
    });
  });
}

const SELECT_AKT = `SELECT a.id_aktivitas, a.jenis_aktivitas, a.jumlah, a.jumlah_sistem, a.waktu, a.id_dokumen, a.id_aktivitas_ref,
    b.id_barang, b.kode_barcode, b.nama_barang, b.satuan,
    la.kode_lokasi AS lokasi_asal, lt.kode_lokasi AS lokasi_tujuan,
    COALESCE(lt.zona, la.zona) AS zona,
    d.no_dokumen, p.id_pengguna, p.nama AS operator, p.peran AS peran_pencatat,
    (SELECT k.id_aktivitas FROM aktivitas k WHERE k.id_aktivitas_ref = a.id_aktivitas LIMIT 1) AS id_koreksi,
    (SELECT r.jenis_aktivitas FROM aktivitas r WHERE r.id_aktivitas = a.id_aktivitas_ref) AS jenis_ref
  FROM aktivitas a
  JOIN barang b ON b.id_barang = a.id_barang
  JOIN pengguna p ON p.id_pengguna = a.id_pengguna
  LEFT JOIN lokasi la ON la.id_lokasi = a.id_lokasi_asal
  LEFT JOIN lokasi lt ON lt.id_lokasi = a.id_lokasi_tujuan
  LEFT JOIN dokumen d ON d.id_dokumen = a.id_dokumen`;

async function ambilSatu(conn, id) {
  const [r] = await (conn || pool).query(`${SELECT_AKT} WHERE a.id_aktivitas = ?`, [id]);
  return r[0];
}

module.exports = { catat, koreksi, ambilSatu, JENIS, SELECT_AKT, DOCK_IN, DOCK_OUT };
