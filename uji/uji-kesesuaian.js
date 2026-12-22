/**
 * Evaluasi metode (Jalur 1): membandingkan hasil proses sistem dengan perhitungan manual dan aturan bisnis.
 *   Bagian A  skenario terkendali satu hari -> stok, KPI, dan peringatan dibandingkan dengan hitungan tangan
 *   Bagian B  riwayat simulasi 14 hari -> stok dan KPI dihitung ulang oleh kode terpisah dari catatan aktivitas
 *   Bagian C  matriks hak akses peran x endpoint
 *   Bagian D  pencatatan bersamaan pada stok dan kapasitas rak
 *
 *   npm run uji:kesesuaian
 * Basis data yang dipakai: sipagu_uji_metode (dibuat ulang setiap kali dijalankan).
 */
const path = require("path"), fs = require("fs");
const { execFileSync } = require("child_process");
process.env.DB_NAME = "sipagu_uji_metode"; process.env.NODE_ENV = "test"; process.env.HTTPS_PORT = "0";
const SV = path.join(__dirname, "..", "server");
const jalan = (f, ...a) => execFileSync(process.execPath, [path.join(SV, f), ...a], { env: process.env, stdio: "ignore" });
const { pool } = require("../server/src/db"), lib = require("../server/src/lib/aktivitas"), kpi = require("../server/src/lib/kpi"), P = require("../server/src/lib/peringatan"), app = require("../server/src/app");
const luaran = {}; const baris = [];
const cek = (bagian, butir, manual, sistem) => { const ok = JSON.stringify(manual) === JSON.stringify(sistem); baris.push({ bagian, butir, manual, sistem, ok }); console.log(`${ok ? "SESUAI " : "BEDA   "} ${bagian} ${butir}: manual ${JSON.stringify(manual)} | sistem ${JSON.stringify(sistem)}`); };
const T = (j, m) => new Date(2026, 11, 21, j, m); // Senin, 21 Desember 2026
const s1 = (n) => Math.round(n * 10) / 10;

async function bagianA() {
  jalan("db/init.js", "--reset");
  const [u] = await pool.query("SELECT id_pengguna i, username n FROM pengguna"); const id = Object.fromEntries(u.map((x) => [x.n, x.i]));
  const dok = async (no, jenis) => (await pool.query("INSERT INTO dokumen (no_dokumen, jenis, mitra, status, id_pengguna) VALUES (?,?,'Mitra Uji','diproses',?)", [no, jenis, id.operator1]))[0].insertId;
  const sj = await dok("SJ-01", "penerimaan"), so = await dok("SO-01", "pengiriman");
  const c = async (j, m, b, n) => { const r = await lib.catat({ ...b, jumlah: n }, id.operator1, { waktu: T(j, m) }); await P.evaluasi(r.aktivitas, T(j, m)); return r.aktivitas.id_aktivitas; };
  const B1 = "BRG-0001", B2 = "BRG-0002", A1 = "A-01-1", A2 = "A-01-2", R = "B-01-1";
  await c(8, 0, { jenis_aktivitas: "penerimaan", kode_barang: B1, id_dokumen: sj }, 60);
  await c(8, 5, { jenis_aktivitas: "penerimaan", kode_barang: B2, id_dokumen: sj }, 40);
  await c(8, 30, { jenis_aktivitas: "penempatan", kode_barang: B1, kode_lokasi_tujuan: A1 }, 40);
  await c(8, 50, { jenis_aktivitas: "penempatan", kode_barang: B1, kode_lokasi_tujuan: A2 }, 20);
  const p59 = (await P.cekPenempatanTerlambat(T(9, 4))).length, p60 = (await P.cekPenempatanTerlambat(T(9, 5))).length;
  await c(9, 10, { jenis_aktivitas: "penempatan", kode_barang: B2, kode_lokasi_tujuan: R }, 40);
  await c(10, 0, { jenis_aktivitas: "pengambilan", kode_barang: B1, kode_lokasi_asal: A1, id_dokumen: so }, 15);
  await c(10, 5, { jenis_aktivitas: "pengambilan", kode_barang: B2, kode_lokasi_asal: R, id_dokumen: so }, 10);
  const salah = await c(10, 10, { jenis_aktivitas: "pengambilan", kode_barang: B1, kode_lokasi_asal: A2, id_dokumen: so }, 5);
  await lib.koreksi(salah, id.supervisor, { waktu: T(10, 20) });
  await c(10, 30, { jenis_aktivitas: "pengiriman", kode_barang: B1, id_dokumen: so }, 15);
  await c(10, 35, { jenis_aktivitas: "pengiriman", kode_barang: B2, id_dokumen: so }, 10);
  await c(11, 0, { jenis_aktivitas: "mutasi", kode_barang: B1, kode_lokasi_asal: A1, kode_lokasi_tujuan: A2 }, 10);
  await c(13, 0, { jenis_aktivitas: "opname", kode_barang: B1, kode_lokasi: A1 }, 15);
  await c(13, 5, { jenis_aktivitas: "opname", kode_barang: B1, kode_lokasi: A2 }, 28);
  await c(13, 10, { jenis_aktivitas: "opname", kode_barang: B2, kode_lokasi: R }, 30);
  await c(14, 0, { jenis_aktivitas: "penerimaan", kode_barang: B1, id_dokumen: sj }, 24);
  await c(14, 45, { jenis_aktivitas: "penempatan", kode_barang: B1, kode_lokasi_tujuan: A1 }, 24);
  await c(15, 0, { jenis_aktivitas: "pengambilan", kode_barang: B2, kode_lokasi_asal: R, id_dokumen: so }, 18);
  await c(15, 20, { jenis_aktivitas: "pengiriman", kode_barang: B2, id_dokumen: so }, 18);
  const [st] = await pool.query("SELECT b.kode_barcode b, l.kode_lokasi l, s.jumlah n FROM stok s JOIN barang b USING(id_barang) JOIN lokasi l USING(id_lokasi)"); const S = (b, l) => st.find((x) => x.b === b && x.l === l)?.n ?? 0;
  // nilai manual berikut dihitung tangan (lihat laporan Bab IV)
  cek("A", "Stok BRG-0001 di A-01-1", 39, S(B1, A1)); cek("A", "Stok BRG-0001 di A-01-2", 28, S(B1, A2)); cek("A", "Stok BRG-0002 di B-01-1", 12, S(B2, R));
  cek("A", "Stok DOCK-IN dan DOCK-OUT", 0, S(B1, "DOCK-IN") + S(B2, "DOCK-IN") + S(B1, "DOCK-OUT") + S(B2, "DOCK-OUT"));
  const h = await kpi.hitung(T(0, 0), new Date(2026, 11, 22));
  cek("A", "Throughput (unit/jam)", 23.9, h.throughput_per_jam.nilai); cek("A", "Dock-to-stock (menit)", 47.4, h.dock_to_stock_menit.nilai);
  cek("A", "Akurasi picking (%)", 75, h.akurasi_picking.nilai); cek("A", "Akurasi persediaan (%)", 66.7, h.akurasi_persediaan.nilai);
  const [pr] = await pool.query("SELECT jenis, COUNT(*) n FROM peringatan GROUP BY jenis"); const N = (j) => Number(pr.find((x) => x.jenis === j)?.n || 0);
  cek("A", "Peringatan terlambat pada menit ke-59 dan ke-60", [0, 1], [p59, p60]); cek("A", "Peringatan selisih stock opname", 1, N("selisih_opname")); cek("A", "Peringatan stok minimum", 1, N("stok_minimum"));
}

async function bagianB() {
  jalan("db/demo.js");
  // stok diputar ulang menurut urutan pemrosesan (id_aktivitas); KPI menurut waktu kejadian
  const [urut] = await pool.query("SELECT * FROM aktivitas ORDER BY id_aktivitas"), [akt] = await pool.query("SELECT * FROM aktivitas ORDER BY waktu, id_aktivitas"), [st] = await pool.query("SELECT * FROM stok");
  const s = new Map(), ubah = (b, l, d) => l && s.set(`${b}|${l}`, (s.get(`${b}|${l}`) || 0) + d); let negatif = 0;
  for (const a of urut) {
    if (a.jenis_aktivitas === "opname") s.set(`${a.id_barang}|${a.id_lokasi_tujuan}`, a.jumlah); else { ubah(a.id_barang, a.id_lokasi_asal, -a.jumlah); ubah(a.id_barang, a.id_lokasi_tujuan, a.jumlah); }
    for (const v of s.values()) if (v < 0) negatif++;
  }
  const beda = st.filter((x) => (s.get(`${x.id_barang}|${x.id_lokasi}`) || 0) !== x.jumlah).length;
  luaran.B = { aktivitas: akt.length, saldo: st.length };
  cek("B", `Saldo stok yang berbeda dari ${st.length} saldo`, 0, beda); cek("B", "Saldo negatif selama riwayat", 0, negatif);
  // KPI dihitung ulang per unit barang, tanpa memakai kode sistem
  const batal = new Set(akt.filter((a) => a.id_aktivitas_ref).map((a) => a.id_aktivitas_ref)), sah = akt.filter((a) => !batal.has(a.id_aktivitas) && a.jenis_aktivitas !== "penyesuaian");
  const jam = new Set(sah.map((a) => a.waktu.toLocaleString("sv").slice(0, 13))), unit = sah.filter((a) => ["penerimaan", "pengiriman"].includes(a.jenis_aktivitas)).reduce((n, a) => n + a.jumlah, 0);
  const antre = {}, lama = []; for (const a of sah) { const q = (antre[a.id_barang] ??= []); if (a.jenis_aktivitas === "penerimaan") for (let i = 0; i < a.jumlah; i++) q.push(a.waktu); if (a.jenis_aktivitas === "penempatan") for (let i = 0; i < a.jumlah; i++) { const t = q.shift(); if (t) lama.push((a.waktu - t) / 60000); } }
  const pick = akt.filter((a) => a.jenis_aktivitas === "pengambilan"), op = {}; for (const a of sah.filter((x) => x.jenis_aktivitas === "opname")) op[a.id_lokasi_tujuan] = op[a.id_lokasi_tujuan] || a.jumlah !== a.jumlah_sistem;
  const lok = Object.values(op), h = await kpi.hitung(new Date(2020, 0, 1), new Date(2100, 0, 1));
  cek("B", "Throughput (unit/jam)", s1(unit / jam.size), h.throughput_per_jam.nilai); cek("B", "Dock-to-stock (menit)", s1(lama.reduce((x, y) => x + y, 0) / lama.length), h.dock_to_stock_menit.nilai);
  cek("B", "Akurasi picking (%)", s1(pick.filter((a) => !batal.has(a.id_aktivitas)).length / pick.length * 100), h.akurasi_picking.nilai); cek("B", "Akurasi persediaan (%)", s1(lok.filter((x) => !x).length / lok.length * 100), h.akurasi_persediaan.nilai);
}

async function bagianCD() {
  const srv = app.listen(0); const U = `http://127.0.0.1:${srv.address().port}`;
  const akun = { operator: ["operator1", "Operator123"], supervisor: ["supervisor", "Supervisor123"], manajer: ["manajer", "Manajer123"] }, kue = { tanpa: "" };
  for (const [r, [username, password]] of Object.entries(akun)) kue[r] = (await fetch(`${U}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, password }) })).headers.get("set-cookie").split(";")[0];
  const minta = (r, m, u, b) => fetch(U + u, { method: m, headers: { "content-type": "application/json", cookie: kue[r] }, body: m === "GET" ? undefined : JSON.stringify(b || {}) });
  // Badan permintaan sengaja kosong: peran yang berhak lolos ke validasi (400/404/409), peran lain ditolak 403.
  const ATURAN = [["POST", "/api/aktivitas", "O"], ["POST", "/api/aktivitas/999999/koreksi", "S"], ["GET", "/api/aktivitas", "OSM"], ["POST", "/api/barang", "S"], ["PUT", "/api/barang/999999", "S"], ["DELETE", "/api/barang/999999", "S"], ["GET", "/api/barang", "OSM"], ["POST", "/api/kategori", "S"], ["POST", "/api/lokasi", "S"], ["PUT", "/api/lokasi/999999", "S"], ["GET", "/api/pengguna", "S"], ["POST", "/api/pengguna", "S"], ["PATCH", "/api/dokumen/999999/verifikasi", "S"], ["PATCH", "/api/dokumen/999999/selesai", "OS"], ["GET", "/api/dashboard", "SM"], ["GET", "/api/peringatan", "SM"], ["PATCH", "/api/peringatan/999999", "S"], ["GET", "/api/kpi", "M"], ["GET", "/api/laporan", "M"]];
  const KODE = { operator: "O", supervisor: "S", manajer: "M" }; let benar = 0, total = 0; luaran.C = [];
  for (const [m, u, boleh] of ATURAN) { const r1 = { m, u, boleh }; for (const r of ["operator", "supervisor", "manajer", "tanpa"]) { const st = (await minta(r, m, u)).status, harap = r === "tanpa" ? 401 : boleh.includes(KODE[r]) ? "izin" : 403; const ok = harap === "izin" ? ![401, 403, 500].includes(st) : st === harap; r1[r] = st; total++; if (ok) benar++; else console.log("  BEDA", m, u, r, st, "seharusnya", harap); } luaran.C.push(r1); }
  cek("C", `Kombinasi peran dan endpoint yang sesuai dari ${total}`, total, benar);

  // D. pencatatan bersamaan
  jalan("db/init.js", "--reset"); for (const [r, [username, password]] of Object.entries(akun)) kue[r] = (await fetch(`${U}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, password }) })).headers.get("set-cookie").split(";")[0];
  const [[op]] = await pool.query("SELECT id_pengguna i FROM pengguna WHERE username='operator1'"); const d = async (no, j) => (await pool.query("INSERT INTO dokumen (no_dokumen, jenis, mitra, status, id_pengguna) VALUES (?,?,'Mitra Uji','diproses',?)", [no, j, op.i]))[0].insertId;
  const sj = await d("SJ-D", "penerimaan"), so = await d("SO-D", "pengiriman");
  for (const b of ["BRG-0001", "BRG-0002"]) await lib.catat({ jenis_aktivitas: "penerimaan", kode_barang: b, jumlah: 500, id_dokumen: sj }, op.i);
  await lib.catat({ jenis_aktivitas: "penempatan", kode_barang: "BRG-0001", kode_lokasi_tujuan: "A-01-1", jumlah: 50 }, op.i);
  const r = await Promise.all(Array.from({ length: 20 }, () => minta("operator", "POST", "/api/aktivitas", { jenis_aktivitas: "pengambilan", kode_barang: "BRG-0001", kode_lokasi_asal: "A-01-1", jumlah: 4, id_dokumen: so }))); const [[x]] = await pool.query("SELECT s.jumlah n FROM stok s JOIN lokasi USING(id_lokasi) JOIN barang USING(id_barang) WHERE kode_lokasi='A-01-1' AND kode_barcode='BRG-0001'");
  cek("D", "20 pengambilan 4 unit serentak dari stok 50: diterima dan sisa stok", [12, 2], [r.filter((y) => y.status === 201).length, x.n]);
  for (const [kondisi, awal] of [["rak kosong", 0], ["rak sudah berisi kedua barang", 1]]) {
    let lewat = 0, galat = 0, terima = 0;
    for (let i = 0; i < 10; i++) {
      const kodeL = `Z${awal}-${i}`; await pool.query("INSERT INTO lokasi (kode_lokasi, zona, rak, kapasitas) VALUES (?, 'Z', 'Rak uji', 20)", [kodeL]);
      if (awal) for (const b of ["BRG-0001", "BRG-0002"]) await lib.catat({ jenis_aktivitas: "penempatan", kode_barang: b, kode_lokasi_tujuan: kodeL, jumlah: awal }, op.i);
      const q = await Promise.all(["BRG-0001", "BRG-0002"].map((b) => minta("operator", "POST", "/api/aktivitas", { jenis_aktivitas: "penempatan", kode_barang: b, kode_lokasi_tujuan: kodeL, jumlah: 15 })));
      galat += q.filter((y) => y.status >= 500).length; terima += q.filter((y) => y.status === 201).length;
      const [[y]] = await pool.query("SELECT SUM(jumlah) n FROM stok JOIN lokasi USING(id_lokasi) WHERE kode_lokasi=?", [kodeL]); if (Number(y.n) > 20) lewat++;
    }
    cek("D", `Dua penempatan 15 unit serentak ke ${kondisi} berkapasitas 20 (10 percobaan): [diterima, galat server, rak melebihi kapasitas]`, [10, 0, 0], [terima, galat, lewat]);
  }
  srv.close();
}

(async () => { await bagianA(); await bagianB(); await bagianCD(); const dir = path.join(__dirname, "..", "hasil-uji"); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "uji-kesesuaian.json"), JSON.stringify({ baris, ...luaran }, null, 1)); console.log(`\n${baris.filter((b) => b.ok).length} dari ${baris.length} butir sesuai.`); })()
  .catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => { pool.end(); setTimeout(() => process.exit(), 200); });
