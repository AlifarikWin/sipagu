// Uji integrasi API tahap 1. Memakai basis data terpisah "sipagu_test" yang dibuat ulang setiap kali uji dijalankan.
process.env.NODE_ENV = "test";
process.env.DB_NAME = process.env.DB_NAME_TEST || "sipagu_test";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

let server, base, pool;
before(async () => {
  execFileSync(process.execPath, [path.join(__dirname, "..", "db", "init.js"), "--reset"], { env: process.env, stdio: "pipe" });
  const app = require("../src/app");
  pool = require("../src/db").pool;
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await pool.end(); });

/** klien kecil yang menyimpan cookie sesi */
function client() {
  let cookie = "";
  return async (method, url, body) => {
    const r = await fetch(base + url, {
      method, headers: { "content-type": "application/json", cookie }, body: body ? JSON.stringify(body) : undefined,
    });
    const sc = r.headers.get("set-cookie");
    if (sc) cookie = sc.split(";")[0];
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
}
const login = async (u, p) => { const c = client(); const r = await c("POST", "/api/auth/login", { username: u, password: p }); return [c, r]; };

test("login: kata sandi salah ditolak dengan pesan umum", async () => {
  const [, r] = await login("supervisor", "salah");
  assert.equal(r.status, 401);
  assert.match(r.body.message, /salah/);
});

test("login: isian kosong menghasilkan pesan per kolom", async () => {
  const [, r] = await login("", "");
  assert.equal(r.status, 400);
  assert.ok(r.body.fields.username && r.body.fields.password);
});

test("akses API tanpa login ditolak (401)", async () => {
  const r = await client()("GET", "/api/barang");
  assert.equal(r.status, 401);
});

test("login berhasil dan /me mengembalikan peran", async () => {
  const [c, r] = await login("Supervisor", "Supervisor123"); // nama pengguna tidak peka huruf besar
  assert.equal(r.status, 200);
  const me = await c("GET", "/api/auth/me");
  assert.equal(me.body.user.peran, "supervisor");
});

test("RBAC: operator dan manajer tidak dapat mengubah data master atau mengelola pengguna", async () => {
  const [op] = await login("operator1", "Operator123");
  const [mj] = await login("manajer", "Manajer123");
  assert.equal((await op("POST", "/api/kategori", { nama_kategori: "X" })).status, 403);
  assert.equal((await mj("DELETE", "/api/barang/1")).status, 403);
  assert.equal((await op("GET", "/api/pengguna")).status, 403);
  assert.equal((await mj("GET", "/api/barang")).status, 200); // tetap dapat melihat
});

test("barang: tambah, cari, ubah, validasi, kode ganda, hapus", async () => {
  const [c] = await login("supervisor", "Supervisor123");
  const { body: kode } = await c("GET", "/api/barang/kode-berikutnya");
  assert.equal(kode.kode, "BRG-0013");
  const add = await c("POST", "/api/barang", { kode_barcode: " brg-0013 ", nama_barang: "Kopi Sachet", id_kategori: 2, satuan: "pak", stok_minimum: 5 });
  assert.equal(add.status, 201);
  const cari = await c("GET", "/api/barang?q=kopi");
  assert.equal(cari.body.data.length, 1);
  assert.equal(cari.body.data[0].kode_barcode, "BRG-0013");
  const dup = await c("POST", "/api/barang", { kode_barcode: "BRG-0013", nama_barang: "Lain", id_kategori: 2, satuan: "pak", stok_minimum: 0 });
  assert.equal(dup.status, 409);
  const bad = await c("POST", "/api/barang", { kode_barcode: "BRG 01!", nama_barang: "", id_kategori: "", satuan: "", stok_minimum: -1 });
  assert.equal(bad.status, 400);
  for (const f of ["kode_barcode", "nama_barang", "id_kategori", "satuan", "stok_minimum"]) assert.ok(bad.body.fields[f], f);
  const id = add.body.data.id_barang;
  assert.equal((await c("PUT", `/api/barang/${id}`, { kode_barcode: "BRG-0013", nama_barang: "Kopi Sachet 20 g", id_kategori: 2, satuan: "pak", stok_minimum: 6 })).status, 200);
  assert.equal((await c("DELETE", `/api/barang/${id}`)).status, 200);
  assert.equal((await c("GET", `/api/barang/${id}`)).status, 404);
});

test("kategori yang masih dipakai barang tidak dapat dihapus", async () => {
  const [c] = await login("supervisor", "Supervisor123");
  const r = await c("DELETE", "/api/kategori/1");
  assert.equal(r.status, 409);
  assert.match(r.body.message, /masih digunakan/);
});

test("lokasi: DOCK-IN tidak dapat dihapus atau diganti kodenya", async () => {
  const [c] = await login("supervisor", "Supervisor123");
  const list = await c("GET", "/api/lokasi?q=DOCK");
  const dock = list.body.data.find((l) => l.kode_lokasi === "DOCK-IN");
  assert.ok(dock.khusus);
  assert.equal(list.body.data[0].kode_lokasi, "DOCK-IN");
  assert.equal((await c("DELETE", `/api/lokasi/${dock.id_lokasi}`)).status, 400);
  assert.equal((await c("PUT", `/api/lokasi/${dock.id_lokasi}`, { kode_lokasi: "DOCK-X", zona: "DOCK", rak: "x", kapasitas: 0 })).status, 400);
});

test("pengguna: tambah operator, login, nonaktifkan lalu sesinya langsung tidak berlaku", async () => {
  const [sv] = await login("supervisor", "Supervisor123");
  const add = await sv("POST", "/api/pengguna", { nama: "Operator Tiga", username: "operator3", peran: "operator", password: "Rahasia123" });
  assert.equal(add.status, 201);
  const dup = await sv("POST", "/api/pengguna", { nama: "X", username: "operator3", peran: "operator", password: "Rahasia123" });
  assert.equal(dup.status, 400);
  const [op] = await login("operator3", "Rahasia123");
  assert.equal((await op("GET", "/api/auth/me")).status, 200);
  const id = add.body.data.id_pengguna;
  assert.equal((await sv("PUT", `/api/pengguna/${id}`, { nama: "Operator Tiga", peran: "operator", status_aktif: false })).status, 200);
  assert.equal((await op("GET", "/api/auth/me")).status, 401);
  const [, again] = await login("operator3", "Rahasia123");
  assert.equal(again.status, 403);
});

test("supervisor tidak dapat menonaktifkan diri sendiri", async () => {
  const [sv] = await login("supervisor", "Supervisor123");
  const me = (await sv("GET", "/api/auth/me")).body.user;
  const r = await sv("PUT", `/api/pengguna/${me.id}`, { nama: me.nama, peran: "supervisor", status_aktif: false });
  assert.equal(r.status, 400);
});

test("ganti kata sandi sendiri", async () => {
  const [op] = await login("operator2", "Operator123");
  assert.equal((await op("PUT", "/api/auth/password", { lama: "salah", baru: "BaruSekali1" })).status, 400);
  assert.equal((await op("PUT", "/api/auth/password", { lama: "Operator123", baru: "BaruSekali1" })).status, 200);
  const [, r] = await login("operator2", "BaruSekali1");
  assert.equal(r.status, 200);
});
