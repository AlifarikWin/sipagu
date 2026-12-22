// Uji integrasi tahap 2: pencatatan aktivitas, stok, dokumen, dan siaran WebSocket.
process.env.NODE_ENV = "test";
process.env.DB_NAME = "sipagu_test_aktivitas";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");
const { io: ioClient } = require("socket.io-client");

let server, base, pool;
before(async () => {
  execFileSync(process.execPath, [path.join(__dirname, "..", "db", "init.js"), "--reset"], { env: process.env, stdio: "pipe" });
  const app = require("../src/app");
  const { initSocket } = require("../src/socket");
  pool = require("../src/db").pool;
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
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  return c;
}
async function login(u, p) { const c = client(); const r = await c.req("POST", "/api/auth/login", { username: u, password: p }); assert.equal(r.status, 200); return c; }
const stok = async (c, kb, kl) => (await c.req("GET", `/api/stok/cek?kode_barang=${kb}&kode_lokasi=${kl}`)).body.jumlah;

let op, sv, dokTerima, dokKirim;

test("persiapan: login dan dokumen", async () => {
  op = await login("operator1", "Operator123");
  sv = await login("supervisor", "Supervisor123");
  const r1 = await op.req("POST", "/api/dokumen", { jenis: "penerimaan", no_dokumen: "sj-001", mitra: "PT Pemasok Jaya" });
  assert.equal(r1.status, 201);
  assert.equal(r1.body.data.no_dokumen, "SJ-001");
  dokTerima = r1.body.data.id_dokumen;
  const dup = await op.req("POST", "/api/dokumen", { jenis: "penerimaan", no_dokumen: "SJ-001", mitra: "X" });
  assert.equal(dup.status, 400);
  const r2 = await op.req("POST", "/api/dokumen", { jenis: "pengiriman", no_dokumen: "SO-001", mitra: "Toko Makmur" });
  dokKirim = r2.body.data.id_dokumen;
  const open = await op.req("GET", "/api/dokumen?jenis=penerimaan&status=terbuka");
  assert.equal(open.body.data.length, 1);
});

test("hanya operator yang dapat mencatat aktivitas", async () => {
  const r = await sv.req("POST", "/api/aktivitas", { jenis_aktivitas: "penerimaan", kode_barang: "BRG-0001", jumlah: 1, id_dokumen: dokTerima });
  assert.equal(r.status, 403);
});

test("penerimaan wajib dokumen dan menambah stok DOCK-IN", async () => {
  const tanpa = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "penerimaan", kode_barang: "BRG-0001", jumlah: 10 });
  assert.equal(tanpa.status, 400);
  assert.ok(tanpa.body.fields.id_dokumen);
  const salah = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "penerimaan", kode_barang: "BRG-0001", jumlah: 10, id_dokumen: dokKirim });
  assert.equal(salah.status, 400);
  const r = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "penerimaan", kode_barang: "brg-0001", jumlah: 40, id_dokumen: dokTerima });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.lokasi_tujuan, "DOCK-IN");
  assert.equal(r.body.data.no_dokumen, "SJ-001");
  assert.equal(await stok(op, "BRG-0001", "DOCK-IN"), 40);
});

test("kode barang tidak terdaftar dan jumlah nol ditolak", async () => {
  const a = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "penerimaan", kode_barang: "BRG-9999", jumlah: 1, id_dokumen: dokTerima });
  assert.equal(a.status, 400);
  assert.ok(a.body.fields.kode_barang);
  const b = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "penerimaan", kode_barang: "BRG-0001", jumlah: 0, id_dokumen: dokTerima });
  assert.equal(b.status, 400);
});

test("penempatan memindahkan stok DOCK-IN ke rak, dan menolak bila melebihi stok", async () => {
  const lebih = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "penempatan", kode_barang: "BRG-0001", kode_lokasi_tujuan: "A-01-1", jumlah: 41 });
  assert.equal(lebih.status, 409);
  assert.match(lebih.body.message, /Tersedia 40/);
  const dock = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "penempatan", kode_barang: "BRG-0001", kode_lokasi_tujuan: "DOCK-OUT", jumlah: 1 });
  assert.equal(dock.status, 400);
  const r = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "penempatan", kode_barang: "BRG-0001", kode_lokasi_tujuan: "A-01-1", jumlah: 30 });
  assert.equal(r.status, 201);
  assert.equal(await stok(op, "BRG-0001", "DOCK-IN"), 10);
  assert.equal(await stok(op, "BRG-0001", "A-01-1"), 30);
});

test("kapasitas rak tidak boleh terlampaui", async () => {
  await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "penerimaan", kode_barang: "BRG-0002", jumlah: 200, id_dokumen: dokTerima });
  const r = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "penempatan", kode_barang: "BRG-0002", kode_lokasi_tujuan: "A-01-1", jumlah: 71 });
  assert.equal(r.status, 409);
  assert.match(r.body.message, /Kapasitas A-01-1/);
});

test("mutasi antarrak dan larangan lokasi sama", async () => {
  const sama = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "mutasi", kode_barang: "BRG-0001", kode_lokasi_asal: "A-01-1", kode_lokasi_tujuan: "A-01-1", jumlah: 1 });
  assert.equal(sama.status, 400);
  const r = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "mutasi", kode_barang: "BRG-0001", kode_lokasi_asal: "A-01-1", kode_lokasi_tujuan: "B-02-1", jumlah: 5 });
  assert.equal(r.status, 201);
  assert.equal(await stok(op, "BRG-0001", "A-01-1"), 25);
  assert.equal(await stok(op, "BRG-0001", "B-02-1"), 5);
});

test("pengambilan ke DOCK-OUT lalu pengiriman keluar gudang", async () => {
  const r1 = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "pengambilan", kode_barang: "BRG-0001", kode_lokasi_asal: "A-01-1", jumlah: 12, id_dokumen: dokKirim });
  assert.equal(r1.status, 201);
  assert.equal(await stok(op, "BRG-0001", "DOCK-OUT"), 12);
  const lebih = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "pengiriman", kode_barang: "BRG-0001", jumlah: 13, id_dokumen: dokKirim });
  assert.equal(lebih.status, 409);
  const r2 = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "pengiriman", kode_barang: "BRG-0001", jumlah: 12, id_dokumen: dokKirim });
  assert.equal(r2.status, 201);
  assert.equal(r2.body.data.lokasi_tujuan, null);
  assert.equal(await stok(op, "BRG-0001", "DOCK-OUT"), 0);
});

test("stock opname menyimpan jumlah sistem dan menyesuaikan stok (boleh nol)", async () => {
  const r = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "opname", kode_barang: "BRG-0001", kode_lokasi: "A-01-1", jumlah: 11 });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.jumlah_sistem, 13);
  assert.equal(await stok(op, "BRG-0001", "A-01-1"), 11);
  const nol = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "opname", kode_barang: "BRG-0001", kode_lokasi: "B-02-1", jumlah: 0 });
  assert.equal(nol.status, 201);
  assert.equal(await stok(op, "BRG-0001", "B-02-1"), 0);
});

test("pencatatan bersamaan tidak membuat stok negatif", async () => {
  // DOCK-IN BRG-0001 = 10; 5 permintaan serentak masing-masing 3 -> hanya 3 yang boleh berhasil
  const hasil = await Promise.all(Array.from({ length: 5 }, () =>
    op.req("POST", "/api/aktivitas", { jenis_aktivitas: "penempatan", kode_barang: "BRG-0001", kode_lokasi_tujuan: "C-01-1", jumlah: 3 })));
  assert.equal(hasil.filter((h) => h.status === 201).length, 3);
  assert.equal(await stok(op, "BRG-0001", "DOCK-IN"), 1);
});

test("dokumen: selesai, lalu tidak dapat dipakai lagi", async () => {
  const r = await op.req("PATCH", `/api/dokumen/${dokKirim}/selesai`);
  assert.equal(r.status, 200);
  const lagi = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "pengiriman", kode_barang: "BRG-0001", jumlah: 1, id_dokumen: dokKirim });
  assert.equal(lagi.status, 409);
});

test("riwayat: operator hanya melihat miliknya; supervisor melihat semua dan dapat menyaring", async () => {
  const op2 = await login("operator2", "Operator123");
  const kosong = await op2.req("GET", "/api/aktivitas");
  assert.equal(kosong.body.meta.total, 0);
  const semua = await sv.req("GET", "/api/aktivitas?jenis=penempatan");
  assert.ok(semua.body.data.every((a) => a.jenis_aktivitas === "penempatan"));
  const lok = await sv.req("GET", "/api/aktivitas?lokasi=b-02-1");
  assert.equal(lok.body.meta.total, 2);
  const daftar = await sv.req("GET", "/api/aktivitas/operator");
  assert.deepEqual(daftar.body.data.map((o) => o.nama), ["Budi Santoso", "Sari Wulandari"]);
  const budi = daftar.body.data[0].id_pengguna;
  const perOp = await sv.req("GET", `/api/aktivitas?operator=${budi}`);
  assert.ok(perOp.body.meta.total > 0 && perOp.body.data.every((a) => a.operator === "Budi Santoso"));
  assert.equal((await op2.req("GET", "/api/aktivitas/operator")).status, 403);
});

test("stok dan dashboard untuk supervisor", async () => {
  const s = await sv.req("GET", "/api/stok?q=BRG-0001");
  assert.equal(s.body.data[0].total, 1 + 11 + 9);
  assert.ok(s.body.data[0].lokasi.some((l) => l.kode_lokasi === "C-01-1" && l.jumlah === 9));
  assert.equal((await op.req("GET", "/api/stok")).status, 403);
  const d = await sv.req("GET", "/api/dashboard");
  assert.equal(d.status, 200);
  assert.equal(d.body.data.hari_ini.unit_masuk, 240);
  assert.equal(d.body.data.hari_ini.unit_keluar, 12);
  assert.equal(d.body.data.per_jam.length, 24);
  assert.ok(d.body.data.dock.find((x) => x.kode === "DOCK-IN").terisi >= 1);
  assert.ok("aktif" in d.body.data.peringatan && "akurasi_picking" in d.body.data.kpi);
});

test("WebSocket: aktivitas baru langsung diterima supervisor (KNF-01)", async () => {
  const sock = ioClient(base, { extraHeaders: { cookie: sv.cookie }, transports: ["websocket"] });
  await new Promise((r, j) => { sock.on("sistem:terhubung", r); sock.on("connect_error", j); });
  const diterima = new Promise((r) => sock.on("aktivitas:baru", (e) => r({ e, t: Date.now() })));
  const t0 = Date.now();
  const res = await op.req("POST", "/api/aktivitas", { jenis_aktivitas: "mutasi", kode_barang: "BRG-0001", kode_lokasi_asal: "C-01-1", kode_lokasi_tujuan: "C-02-1", jumlah: 1 });
  assert.equal(res.status, 201);
  const { e, t } = await diterima;
  assert.equal(e.id_aktivitas, res.body.data.id_aktivitas);
  assert.ok(t - t0 < 2000, `latensi ${t - t0} ms`);
  sock.close();
});

test("WebSocket: koneksi tanpa login ditolak", async () => {
  const sock = ioClient(base, { transports: ["websocket"], reconnection: false });
  const err = await new Promise((r) => { sock.on("connect_error", (e) => r(e)); sock.on("connect", () => r(null)); });
  assert.ok(err);
  sock.close();
});
