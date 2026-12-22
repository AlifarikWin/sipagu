// Uji integrasi tahap 3: peringatan (Tabel 2.12), penyesuaian, verifikasi dokumen, KPI (Tabel 2.11), dan laporan.
process.env.NODE_ENV = "test";
process.env.DB_NAME = "sipagu_test_tahap3";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");
const { io: ioClient } = require("socket.io-client");

let server, base, pool, lib, P;
before(async () => {
  execFileSync(process.execPath, [path.join(__dirname, "..", "db", "init.js"), "--reset"], { env: process.env, stdio: "pipe" });
  const app = require("../src/app");
  const { initSocket } = require("../src/socket");
  pool = require("../src/db").pool;
  lib = require("../src/lib/aktivitas");
  P = require("../src/lib/peringatan");
  server = http.createServer(app);
  initSocket(server);
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await pool.end(); });

function client() {
  const c = { cookie: "" };
  c.req = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { "content-type": "application/json", cookie: c.cookie }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get("set-cookie");
    if (sc) c.cookie = sc.split(";")[0];
    const type = r.headers.get("content-type") || "";
    return { status: r.status, type, body: type.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
  return c;
}
async function login(u, p) { const c = client(); const r = await c.req("POST", "/api/auth/login", { username: u, password: p }); assert.equal(r.status, 200); return c; }
const tunggu = async (fn, ms = 3000) => {
  const akhir = Date.now() + ms;
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() > akhir) return null; await new Promise((r) => setTimeout(r, 50)); }
};
const sambung = (c) => new Promise((res, rej) => {
  const s = ioClient(base, { extraHeaders: { cookie: c.cookie }, transports: ["websocket"] });
  s.on("connect", () => res(s)); s.on("connect_error", rej);
});
const stok = async (kb, kl) => (await op.req("GET", `/api/stok/cek?kode_barang=${kb}&kode_lokasi=${kl}`)).body.jumlah;
const catat = (c, body) => c.req("POST", "/api/aktivitas", body);

let op, sv, mj, dokIn, dokOut, idOp, idSv;

test("persiapan", async () => {
  [op, sv, mj] = await Promise.all([login("operator1", "Operator123"), login("supervisor", "Supervisor123"), login("manajer", "Manajer123")]);
  dokIn = (await op.req("POST", "/api/dokumen", { jenis: "penerimaan", no_dokumen: "SJ-T3-001", mitra: "PT Uji" })).body.data;
  dokOut = (await op.req("POST", "/api/dokumen", { jenis: "pengiriman", no_dokumen: "SO-T3-001", mitra: "Toko Uji" })).body.data;
  const [u] = await pool.query("SELECT id_pengguna, username FROM pengguna");
  idOp = u.find((x) => x.username === "operator1").id_pengguna;
  idSv = u.find((x) => x.username === "supervisor").id_pengguna;
});

test("BB KF-11: selisih stock opname memicu peringatan tinggi ke supervisor dan manajer, bukan operator", async () => {
  const [sSv, sMj, sOp] = await Promise.all([sambung(sv), sambung(mj), sambung(op)]);
  const diterima = { sv: null, mj: null, op: null };
  sSv.on("peringatan:baru", (p) => (diterima.sv = p));
  sMj.on("peringatan:baru", (p) => (diterima.mj = p));
  sOp.on("peringatan:baru", (p) => (diterima.op = p));
  await catat(op, { jenis_aktivitas: "penerimaan", kode_barang: "BRG-0001", jumlah: 40, id_dokumen: dokIn.id_dokumen });
  await catat(op, { jenis_aktivitas: "penempatan", kode_barang: "BRG-0001", kode_lokasi_tujuan: "A-01-1", jumlah: 40 });
  const r = await catat(op, { jenis_aktivitas: "opname", kode_barang: "BRG-0001", kode_lokasi: "A-01-1", jumlah: 36 });
  assert.equal(r.status, 201);
  assert.ok(await tunggu(() => diterima.sv && diterima.mj));
  await new Promise((x) => setTimeout(x, 200));
  assert.equal(diterima.op, null);
  assert.equal(diterima.sv.jenis, "selisih_opname");
  assert.equal(diterima.sv.tingkat, "tinggi");
  assert.equal(diterima.sv.kode_lokasi, "A-01-1");
  assert.match(diterima.sv.pesan, /tercatat 40, hasil hitung 36 \(selisih -4/);
  [sSv, sMj, sOp].forEach((s) => s.close());

  // opname tanpa selisih tidak memicu peringatan baru
  await catat(op, { jenis_aktivitas: "opname", kode_barang: "BRG-0001", kode_lokasi: "A-01-1", jumlah: 36 });
  await new Promise((x) => setTimeout(x, 200));
  const daftar = await sv.req("GET", "/api/peringatan?jenis=selisih_opname");
  assert.equal(daftar.body.meta.total, 1);
});

test("BB KF-11: stok minimum muncul sekali saat stok rak di bawah minimum", async () => {
  // BRG-0002 minimum 15
  await catat(op, { jenis_aktivitas: "penerimaan", kode_barang: "BRG-0002", jumlah: 20, id_dokumen: dokIn.id_dokumen });
  await catat(op, { jenis_aktivitas: "penempatan", kode_barang: "BRG-0002", kode_lokasi_tujuan: "A-02-1", jumlah: 20 });
  await new Promise((x) => setTimeout(x, 150));
  assert.equal((await sv.req("GET", "/api/peringatan?jenis=stok_minimum")).body.meta.total, 0, "20 >= 15, belum ada peringatan");
  await catat(op, { jenis_aktivitas: "pengambilan", kode_barang: "BRG-0002", kode_lokasi_asal: "A-02-1", jumlah: 10, id_dokumen: dokOut.id_dokumen });
  const p = await tunggu(async () => (await sv.req("GET", "/api/peringatan?jenis=stok_minimum")).body.data[0]);
  assert.ok(p);
  assert.equal(p.tingkat, "sedang");
  assert.match(p.pesan, /tinggal 10 karton, di bawah stok minimum 15/);
  await catat(op, { jenis_aktivitas: "pengambilan", kode_barang: "BRG-0002", kode_lokasi_asal: "A-02-1", jumlah: 1, id_dokumen: dokOut.id_dokumen });
  await new Promise((x) => setTimeout(x, 200));
  assert.equal((await sv.req("GET", "/api/peringatan?jenis=stok_minimum")).body.meta.total, 1, "tidak boleh ganda selama belum ditangani");
});

test("BB KF-11: penempatan terlambat terdeteksi oleh pemeriksaan berkala", async () => {
  const duaJamLalu = new Date(Date.now() - 2 * 3600e3);
  await lib.catat({ jenis_aktivitas: "penerimaan", kode_barang: "BRG-0003", jumlah: 12, id_dokumen: dokIn.id_dokumen }, idOp, { waktu: duaJamLalu });
  await lib.catat({ jenis_aktivitas: "penerimaan", kode_barang: "BRG-0005", jumlah: 5, id_dokumen: dokIn.id_dokumen }, idOp); // baru saja
  const baru = await P.cekPenempatanTerlambat();
  const dk = baru.filter((p) => p.jenis === "penempatan_terlambat");
  assert.deepEqual(dk.map((p) => p.kode_barcode), ["BRG-0003"]);
  assert.equal(dk[0].no_dokumen, "SJ-T3-001");
  assert.match(dk[0].pesan, /\(12 karton\) berada di DOCK-IN sejak .* \(12\d menit\)/);
  assert.equal((await P.cekPenempatanTerlambat()).length, 0, "tidak ganda");
});

test("BB KF-11: manajer hanya melihat selisih opname dan tidak dapat menindaklanjuti", async () => {
  const m = await mj.req("GET", "/api/peringatan");
  assert.ok(m.body.data.length >= 1 && m.body.data.every((p) => p.jenis === "selisih_opname"));
  assert.deepEqual(Object.keys(m.body.aktif), ["selisih_opname"]);
  const sm = (await sv.req("GET", "/api/peringatan?jenis=stok_minimum")).body.data[0];
  assert.equal((await mj.req("GET", `/api/peringatan/${sm.id_peringatan}`)).status, 404);
  assert.equal((await mj.req("PATCH", `/api/peringatan/${m.body.data[0].id_peringatan}`, { catatan: "Sudah dicek" })).status, 403);
  assert.equal((await op.req("GET", "/api/peringatan")).status, 403);
});

test("BB KF-11: tindak lanjut peringatan dengan catatan penanganan", async () => {
  const p = (await sv.req("GET", "/api/peringatan?jenis=selisih_opname")).body.data[0];
  const d = await sv.req("GET", `/api/peringatan/${p.id_peringatan}`);
  assert.equal(d.status, 200);
  assert.match(d.body.data.judul_riwayat, /lokasi A-01-1/);
  assert.ok(d.body.data.riwayat.length >= 2);
  assert.equal(d.body.data.akt_jumlah_sistem, 40);

  const kosong = await sv.req("PATCH", `/api/peringatan/${p.id_peringatan}`, { catatan: "  " });
  assert.equal(kosong.status, 400);
  assert.ok(kosong.body.fields.catatan);

  const sSv = await sambung(sv);
  let selesai = null;
  sSv.on("peringatan:selesai", (x) => (selesai = x));
  const ok = await sv.req("PATCH", `/api/peringatan/${p.id_peringatan}`, { catatan: "4 karung ditemukan rusak, dipindah ke area retur." });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.status, "selesai");
  assert.equal(ok.body.data.penangan, "Dimas Pratama");
  assert.ok(await tunggu(() => selesai));
  sSv.close();
  assert.equal((await sv.req("PATCH", `/api/peringatan/${p.id_peringatan}`, { catatan: "Ulang lagi ya" })).status, 409);
});

test("KNF-04: penyesuaian membalik aktivitas tanpa mengubah catatan asal", async () => {
  const sebelum = await stok("BRG-0002", "A-02-1"); // 9
  const ambil = (await catat(op, { jenis_aktivitas: "pengambilan", kode_barang: "BRG-0002", kode_lokasi_asal: "A-02-1", jumlah: 3, id_dokumen: dokOut.id_dokumen })).body.data;
  assert.equal(await stok("BRG-0002", "A-02-1"), sebelum - 3);

  assert.equal((await op.req("POST", `/api/aktivitas/${ambil.id_aktivitas}/koreksi`)).status, 403);
  const k = await sv.req("POST", `/api/aktivitas/${ambil.id_aktivitas}/koreksi`);
  assert.equal(k.status, 201);
  assert.equal(k.body.data.jenis_aktivitas, "penyesuaian");
  assert.equal(k.body.data.id_aktivitas_ref, ambil.id_aktivitas);
  assert.equal(k.body.data.lokasi_asal, "DOCK-OUT");
  assert.equal(k.body.data.lokasi_tujuan, "A-02-1");
  assert.equal(await stok("BRG-0002", "A-02-1"), sebelum);

  const [[asli]] = await pool.query("SELECT jumlah, jenis_aktivitas FROM aktivitas WHERE id_aktivitas = ?", [ambil.id_aktivitas]);
  assert.deepEqual({ ...asli }, { jumlah: 3, jenis_aktivitas: "pengambilan" }, "catatan asal tidak berubah");
  assert.equal((await sv.req("POST", `/api/aktivitas/${ambil.id_aktivitas}/koreksi`)).status, 409, "hanya sekali");
  assert.equal((await sv.req("POST", `/api/aktivitas/${k.body.data.id_aktivitas}/koreksi`)).status, 400, "penyesuaian tidak dikoreksi lagi");

  const riwayat = await sv.req("GET", `/api/aktivitas?jenis=pengambilan`);
  assert.equal(riwayat.body.data.find((a) => a.id_aktivitas === ambil.id_aktivitas).id_koreksi, k.body.data.id_aktivitas);
});

test("KNF-04: koreksi opname mengembalikan stok sistem; koreksi ditolak bila barang sudah dipakai", async () => {
  const o = (await catat(op, { jenis_aktivitas: "opname", kode_barang: "BRG-0001", kode_lokasi: "A-01-1", jumlah: 30 })).body.data; // 36 -> 30
  assert.equal(await stok("BRG-0001", "A-01-1"), 30);
  assert.equal((await sv.req("POST", `/api/aktivitas/${o.id_aktivitas}/koreksi`)).status, 201);
  assert.equal(await stok("BRG-0001", "A-01-1"), 36);

  const terima = (await catat(op, { jenis_aktivitas: "penerimaan", kode_barang: "BRG-0006", jumlah: 5, id_dokumen: dokIn.id_dokumen })).body.data;
  await catat(op, { jenis_aktivitas: "penempatan", kode_barang: "BRG-0006", kode_lokasi_tujuan: "B-01-1", jumlah: 5 });
  const tolak = await sv.req("POST", `/api/aktivitas/${terima.id_aktivitas}/koreksi`);
  assert.equal(tolak.status, 409);
  assert.match(tolak.body.message, /stok di DOCK-IN tinggal 0/);
});

test("BB KF-12: verifikasi dokumen oleh supervisor", async () => {
  assert.equal((await sv.req("PATCH", `/api/dokumen/${dokIn.id_dokumen}/verifikasi`)).status, 409, "belum selesai");
  assert.equal((await op.req("PATCH", `/api/dokumen/${dokIn.id_dokumen}/selesai`)).status, 200);
  assert.equal((await op.req("PATCH", `/api/dokumen/${dokIn.id_dokumen}/verifikasi`)).status, 403);
  assert.equal((await mj.req("PATCH", `/api/dokumen/${dokIn.id_dokumen}/verifikasi`)).status, 403);
  const v = await sv.req("PATCH", `/api/dokumen/${dokIn.id_dokumen}/verifikasi`);
  assert.equal(v.status, 200);
  assert.equal(v.body.data.status, "terverifikasi");
  assert.equal(v.body.data.verifikator, "Dimas Pratama");
  assert.equal((await sv.req("PATCH", `/api/dokumen/${dokIn.id_dokumen}/verifikasi`)).status, 409);
  const d = await mj.req("GET", `/api/dokumen/${dokIn.id_dokumen}`);
  assert.ok(d.body.data.aktivitas.length >= 4);
  assert.equal((await op.req("GET", `/api/dokumen/${dokIn.id_dokumen}`)).status, 403);
  const r = await catat(op, { jenis_aktivitas: "penerimaan", kode_barang: "BRG-0001", jumlah: 1, id_dokumen: dokIn.id_dokumen });
  assert.equal(r.status, 409, "dokumen tertutup tidak dapat dipakai");
});

test("KPI Tabel 2.11 dihitung tepat dari data terkendali", async () => {
  const t = (jam, menit = 0) => new Date(2026, 0, 5, jam, menit);
  const [ins] = await pool.query("INSERT INTO dokumen (no_dokumen, jenis, mitra, status, id_pengguna, tanggal) VALUES ('SJ-KPI', 'penerimaan', 'X', 'diproses', ?, ?), ('SO-KPI', 'pengiriman', 'Y', 'diproses', ?, ?)",
    [idOp, t(8), idOp, t(8)]);
  const dIn = ins.insertId, dOut = ins.insertId + 1;
  const c = (body, w) => lib.catat(body, idOp, { waktu: w });
  // Dock-to-stock: 10 unit x 30 menit, 10 x 60, 10 x 120 => 2100/30 = 70 menit
  await c({ jenis_aktivitas: "penerimaan", kode_barang: "BRG-0004", jumlah: 10, id_dokumen: dIn }, t(8));
  await c({ jenis_aktivitas: "penempatan", kode_barang: "BRG-0004", kode_lokasi_tujuan: "C-01-1", jumlah: 10 }, t(8, 30));
  await c({ jenis_aktivitas: "penerimaan", kode_barang: "BRG-0004", jumlah: 20, id_dokumen: dIn }, t(9));
  await c({ jenis_aktivitas: "penempatan", kode_barang: "BRG-0004", kode_lokasi_tujuan: "C-01-1", jumlah: 10 }, t(10));
  await c({ jenis_aktivitas: "penempatan", kode_barang: "BRG-0004", kode_lokasi_tujuan: "C-01-2", jumlah: 10 }, t(11));
  // Picking: 4 pengambilan, 1 dikoreksi => 75%
  const picks = [];
  for (const m of [5, 10, 15, 20]) picks.push((await c({ jenis_aktivitas: "pengambilan", kode_barang: "BRG-0004", kode_lokasi_asal: "C-01-1", jumlah: 2, id_dokumen: dOut }, t(10, m))).aktivitas);
  await lib.koreksi(picks[1].id_aktivitas, idSv, { waktu: t(11, 30) });
  await c({ jenis_aktivitas: "pengiriman", kode_barang: "BRG-0004", jumlah: 5, id_dokumen: dOut }, t(11, 40));
  // Persediaan: 2 lokasi dihitung, 1 berselisih => 50%
  await c({ jenis_aktivitas: "opname", kode_barang: "BRG-0004", kode_lokasi: "C-01-2", jumlah: 10 }, t(11, 45));
  await c({ jenis_aktivitas: "opname", kode_barang: "BRG-0004", kode_lokasi: "C-01-1", jumlah: 13 }, t(11, 50)); // sistem 14

  assert.equal((await sv.req("GET", "/api/kpi?dari=2026-01-05")).status, 403, "KPI untuk manajer (Tabel 2.13)");
  const r = await mj.req("GET", "/api/kpi?dari=2026-01-05&sampai=2026-01-05");
  assert.equal(r.status, 200);
  const k = r.body.data;
  assert.equal(k.dock_to_stock_menit.nilai, 70);
  assert.equal(k.dock_to_stock_menit.unit, 30);
  assert.deepEqual([k.akurasi_picking.total, k.akurasi_picking.dikoreksi, k.akurasi_picking.nilai], [4, 1, 75]);
  assert.deepEqual([k.akurasi_persediaan.lokasi, k.akurasi_persediaan.berselisih, k.akurasi_persediaan.nilai], [2, 1, 50]);
  // unit masuk 30 + keluar 5 = 35 dalam 4 jam operasional (08, 09, 10, 11)
  assert.deepEqual([k.throughput_per_jam.unit, k.throughput_per_jam.jam_operasional, k.throughput_per_jam.nilai], [35, 4, 8.8]);
  assert.equal((await mj.req("GET", "/api/kpi?dari=2026-01-06")).body.data.dock_to_stock_menit.nilai, null, "hari tanpa data");
});

test("BB KF-14: laporan JSON, PDF, dan Excel", async () => {
  const j = await mj.req("GET", "/api/laporan?dari=2026-01-04&sampai=2026-01-06");
  assert.equal(j.status, 200);
  const L = j.body.data;
  assert.equal(L.rekap.length, 3);
  const hari = L.rekap.find((x) => x.tanggal === "2026-01-05");
  assert.deepEqual([hari.penerimaan, hari.penempatan, hari.pengambilan, hari.pengiriman, hari.opname, hari.penyesuaian], [2, 3, 4, 1, 2, 1]);
  assert.equal(hari.unit_masuk, 30);
  assert.equal(L.total.total, 13);

  const f = await mj.req("GET", "/api/laporan?dari=2026-01-05&jenis=pengambilan");
  assert.deepEqual(f.body.data.kolom.map((k) => k.id), ["pengambilan"]);

  const pdf = await mj.req("GET", "/api/laporan?dari=2026-01-05&format=pdf");
  assert.equal(pdf.status, 200);
  assert.match(pdf.type, /application\/pdf/);
  assert.equal(pdf.body.subarray(0, 5).toString(), "%PDF-");

  const xl = await mj.req("GET", "/api/laporan?dari=2026-01-05&format=xlsx");
  assert.equal(xl.status, 200);
  assert.equal(xl.body.subarray(0, 2).toString(), "PK");
  const ExcelJS = require("exceljs");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xl.body);
  assert.deepEqual(wb.worksheets.map((w) => w.name), ["Ringkasan", "Rekap Harian", "Rincian Aktivitas"]);
  assert.equal(wb.getWorksheet("Rincian Aktivitas").rowCount, 14);

  assert.equal((await mj.req("GET", "/api/laporan?dari=2026-01-06&sampai=2026-01-05")).status, 400);
  assert.equal((await mj.req("GET", "/api/laporan?dari=2026-02-30")).status, 400);
  assert.equal((await mj.req("GET", "/api/laporan?dari=2024-01-01&sampai=2026-01-05")).status, 400);
  assert.equal((await mj.req("GET", "/api/laporan?format=doc")).status, 400);
  assert.equal((await sv.req("GET", "/api/laporan")).status, 403);
});

test("dashboard memuat KPI hari ini dan peringatan aktif", async () => {
  const d = (await sv.req("GET", "/api/dashboard")).body.data;
  assert.ok(d.peringatan.aktif >= 2);
  assert.ok(d.peringatan.daftar.length >= 2);
  assert.equal(typeof d.kpi.throughput_sejam, "number");
  assert.ok(d.kpi.throughput_sejam >= 40);
  const m = (await mj.req("GET", "/api/dashboard")).body.data;
  assert.ok(m.peringatan.daftar.every((p) => p.jenis === "selisih_opname"));
});
