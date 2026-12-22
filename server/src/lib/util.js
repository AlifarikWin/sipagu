const { z } = require("zod");

/** Parameter daftar: pencarian dan halaman */
const listQuery = z.object({
  q: z.string().trim().max(100).optional().default(""),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const idParam = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) {
    const { badRequest } = require("./errors");
    throw badRequest("Parameter identitas tidak valid.");
  }
  return n;
};

const like = (q) => `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`;

/** Kode yang dapat dikodekan Code 128: huruf besar, angka, tanda hubung, titik, garis miring */
const kodeSchema = (label, max) =>
  z.string({ error: `${label} wajib diisi.` }).trim().toUpperCase()
    .min(1, `${label} wajib diisi.`)
    .max(max, `${label} maksimal ${max} karakter.`)
    .regex(/^[A-Z0-9][A-Z0-9\-./]*$/, `${label} hanya boleh berisi huruf, angka, tanda hubung (-), titik, atau garis miring.`);

const teks = (label, max, min = 1) =>
  z.string({ error: `${label} wajib diisi.` }).trim()
    .min(min, min === 1 ? `${label} wajib diisi.` : `${label} minimal ${min} karakter.`)
    .max(max, `${label} maksimal ${max} karakter.`);

const bilangan = (label, max = 1_000_000) =>
  z.coerce.number({ error: `${label} harus berupa angka.` })
    .int(`${label} harus bilangan bulat.`).min(0, `${label} tidak boleh negatif.`).max(max, `${label} terlalu besar.`);

/** Tanggal lokal YYYY-MM-DD. */
const tglLokal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Periode laporan dari parameter ?dari=YYYY-MM-DD&sampai=YYYY-MM-DD (keduanya inklusif, bawaan hari ini).
 * Mengembalikan batas waktu [dari, sampai) dalam zona waktu lokal server.
 */
function periode(query, maksHari = 366) {
  const { badRequest } = require("./errors");
  const pola = /^\d{4}-\d{2}-\d{2}$/;
  const hariIni = tglLokal(new Date());
  const a = query.dari || hariIni, b = query.sampai || a;
  if (!pola.test(a) || !pola.test(b)) throw badRequest("Format tanggal harus YYYY-MM-DD.");
  const [y1, m1, d1] = a.split("-").map(Number), [y2, m2, d2] = b.split("-").map(Number);
  const dari = new Date(y1, m1 - 1, d1), akhir = new Date(y2, m2 - 1, d2);
  if (Number.isNaN(dari.getTime()) || Number.isNaN(akhir.getTime()) || tglLokal(dari) !== a || tglLokal(akhir) !== b)
    throw badRequest("Tanggal tidak valid.");
  if (akhir < dari) throw badRequest("Tanggal akhir tidak boleh sebelum tanggal awal.", { sampai: "Tanggal akhir tidak boleh sebelum tanggal awal." });
  const sampai = new Date(y2, m2 - 1, d2 + 1);
  const hari = Math.round((sampai - dari) / 864e5);
  if (hari > maksHari) throw badRequest(`Periode maksimal ${maksHari} hari.`);
  return { dari, sampai, teksDari: a, teksSampai: b, hari };
}

module.exports = { listQuery, idParam, like, kodeSchema, teks, bilangan, periode, tglLokal };
