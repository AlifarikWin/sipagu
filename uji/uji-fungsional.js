/**
 * Uji fungsional (black box) SIPAGU melalui antarmuka, dikendalikan otomatis dengan Playwright.
 * Skrip membuat basis data terpisah (sipagu_uji_fungsional) sehingga data utama tidak terganggu.
 *
 *   npm run build            (sekali, agar antarmuka tersedia)
 *   npm run uji:fungsional   (hasil: hasil-uji/uji-fungsional.csv dan tangkapan layar)
 *
 * Peramban: Google Chrome yang terpasang. Bila letaknya tidak baku, isi variabel CHROME_PATH.
 */
const fs = require("fs"), os = require("os"), path = require("path");
const { spawn, execFileSync } = require("child_process");
const { chromium } = require("playwright-core");
const mysql = require("mysql2/promise");

const AKAR = path.join(__dirname, "..");
const KELUARAN = path.join(AKAR, "hasil-uji"), GAMBAR = path.join(KELUARAN, "fungsional");
fs.mkdirSync(GAMBAR, { recursive: true });
require("dotenv").config({ path: path.join(AKAR, "server", ".env") });
const env = { ...process.env, DB_NAME: "sipagu_uji_fungsional", PORT: "3100", HTTPS_PORT: "0", PENEMPATAN_BATAS_MENIT: "1", PERINGATAN_INTERVAL_DETIK: "10" };
const URL = "http://localhost:3100";
const SANDI = { supervisor: "Supervisor123", manajer: "Manajer123", operator1: "Operator123" };

let server, db;
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
async function nyalakan() {
  server = spawn(process.execPath, ["src/index.js"], { cwd: path.join(AKAR, "server"), env, stdio: "ignore" });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${URL}/api/kesehatan`)).ok) return; } catch { /* menunggu */ } await tidur(250); }
  throw new Error("Server uji tidak dapat dijalankan.");
}
const matikan = () => new Promise((r) => { if (!server || server.exitCode !== null) return r(); server.once("exit", r); server.kill(); });

const stok = async (barang, lokasi) => {
  const [[r]] = await db.query("SELECT COALESCE(SUM(s.jumlah),0) n FROM stok s JOIN barang b USING(id_barang) JOIN lokasi l USING(id_lokasi) WHERE b.kode_barcode=? AND l.kode_lokasi=?", [barang, lokasi]);
  return Number(r.n);
};
const satu = async (sql, a = []) => (await db.query(sql, a))[0][0];

const hasil = [];
async function uji(kode, kf, langkah, harapan, fn) {
  let aktual, lulus;
  try { [lulus, aktual] = await fn(); } catch (e) { lulus = false; aktual = `Skrip berhenti: ${String(e.message).split("\n").slice(0, 4).join(" ")}`; }
  hasil.push({ kode, kf, langkah, harapan, aktual, status: lulus ? "Lulus" : "Gagal" });
  console.log(`${lulus ? "LULUS" : "GAGAL"}  ${kode} ${kf}  ${aktual}`);
}
const foto = (p, n) => p.screenshot({ path: path.join(GAMBAR, `${n}.png`) });
const teks = async (p, t, ms = 8000) => { const l = p.getByText(t).first(); await l.waitFor({ timeout: ms }); return (await l.innerText()).replace(/\s+/g, " ").trim(); };

async function masuk(b, user, sandi, opsi = {}) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, locale: "id-ID", acceptDownloads: true, ...opsi });
  const p = await ctx.newPage();
  await p.goto(`${URL}/masuk`);
  await p.getByLabel("Nama pengguna").fill(user);
  await p.getByLabel(/^Kata sandi/).first().fill(sandi);
  await p.getByRole("button", { name: "Masuk", exact: true }).click();
  return p;
}
async function kode(p, k) { // jalur "Ketik kode"
  const tombol = p.getByRole("button", { name: "Ketik kode" });
  await p.getByLabel("Kode barcode").or(tombol).first().waitFor();
  if (await tombol.isVisible()) await tombol.click();
  await p.getByLabel("Kode barcode").fill(k);
  await p.getByRole("button", { name: "OK", exact: true }).click();
}
async function bukaAktivitas(p, jenis, dok) {
  await p.goto(`${URL}/aktivitas/${jenis}`);
  if (!dok) return;
  const nomor = p.getByLabel(/^Nomor (surat jalan|pesanan)/), baru = p.getByRole("button", { name: "Buat dokumen baru" }), terpilih = p.getByText(dok.no);
  await nomor.or(baru).or(terpilih).first().waitFor();
  const ada = p.getByRole("button", { name: new RegExp(dok.no) });
  if (await ada.count()) return ada.first().click();
  if (await terpilih.count()) return;
  if (await baru.count()) await baru.click();
  await nomor.fill(dok.no); await p.getByLabel(/^Nama (pemasok|pelanggan)/).fill(dok.mitra);
  await p.getByRole("button", { name: "Mulai mencatat" }).click();
}
async function catat(p, jenis, kodeKode, jumlah, dok) {
  await bukaAktivitas(p, jenis, dok);
  for (const k of kodeKode) { await kode(p, k); await p.getByText(k, { exact: true }).last().waitFor(); }
  await p.locator("#jumlah").fill(String(jumlah));
  await p.getByRole("button", { name: "Kirim", exact: true }).click();
  await teks(p, "Data tersimpan");
}
// Formulir mengisi kata sandi awal secara otomatis sesaat setelah terbuka; tunggu agar isian uji tidak tertimpa.
const formPenggunaSiap = (p) => p.waitForFunction(() => [...document.querySelectorAll("#form-pengguna input")].some((i) => i.type === "text" && i.value.length === 8));
const api = async (p, m, u, data) => { const r = await p.request.fetch(`${URL}${u}`, { method: m, data }); return { s: r.status(), b: await r.json().catch(() => ({})) }; };

async function main() {
  execFileSync(process.execPath, ["db/init.js", "--reset"], { cwd: path.join(AKAR, "server"), env, stdio: "ignore" });
  db = await mysql.createConnection({ host: env.DB_HOST || "127.0.0.1", port: env.DB_PORT || 3306, user: env.DB_USER || "root", password: env.DB_PASSWORD || "", database: env.DB_NAME });
  await nyalakan();
  const opsiChrome = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" };
  const b = await chromium.launch(opsiChrome);
  const HP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  let sv, mj, op;

  await uji("U-01", "KF-01", "Login sebagai supervisor, manajer, dan operator1 dengan kata sandi benar.", "Setiap peran masuk ke halaman sesuai perannya.", async () => {
    sv = await masuk(b, "supervisor", SANDI.supervisor); mj = await masuk(b, "manajer", SANDI.manajer); op = await masuk(b, "operator1", SANDI.operator1, HP);
    await teks(sv, "Panel peringatan"); await teks(mj, "Panel peringatan"); await teks(op, "Penerimaan Barang");
    const lap = await mj.getByRole("link", { name: "Laporan dan KPI" }).count(), png = await sv.getByRole("link", { name: "Pengguna" }).count();
    return [lap === 1 && png === 1, "Supervisor dan manajer masuk ke dashboard dengan menu berbeda; operator masuk ke daftar enam aktivitas."];
  });
  await uji("U-02", "KF-01", "Login supervisor dengan kata sandi salah123.", "Akses ditolak dan pesan kesalahan tampil.", async () => {
    const p = await masuk(b, "supervisor", "salah123"); const t = await teks(p, "Nama pengguna atau kata sandi salah."); await foto(p, "U-02"); await p.context().close(); return [true, `Ditolak dengan pesan "${t}"`];
  });
  await uji("U-03", "KF-01", "Manajer membuka alamat /pengguna secara langsung dan memanggil API pengguna.", "Halaman dan API menolak akses.", async () => {
    await mj.goto(`${URL}/pengguna`); const t = await teks(mj, /tidak tersedia untuk peran/); await foto(mj, "U-03"); const r = await api(mj, "GET", "/api/pengguna"); return [r.s === 403, `Halaman menampilkan "${t}"; API membalas status ${r.s}.`];
  });
  await uji("U-04", "KF-02", "Supervisor menambah barang Kopi Bubuk 165 g dengan data lengkap.", "Barang tersimpan dengan kode berikutnya.", async () => {
    await sv.goto(`${URL}/barang`); await sv.getByRole("button", { name: "Tambah barang" }).click(); const d = sv.getByRole("dialog");
    await sv.waitForFunction(() => document.querySelector("#form-barang input")?.value);
    await d.getByLabel(/^Nama barang/).fill("Kopi Bubuk 165 g"); await d.getByLabel(/^Kategori/).selectOption({ label: "Minuman" }); await d.getByLabel(/^Stok minimum/).fill("5");
    await d.getByRole("button", { name: "Simpan barang" }).click(); const t = await teks(sv, "Barang berhasil ditambahkan.");
    const r = await satu("SELECT kode_barcode FROM barang WHERE nama_barang='Kopi Bubuk 165 g'"); return [r?.kode_barcode === "BRG-0013", `Tersimpan dengan kode ${r?.kode_barcode}; pesan "${t}"`];
  });
  await uji("U-05", "KF-02", "Supervisor menambah barang dengan kode BRG-0001 yang sudah ada dan stok minimum -1.", "Kedua masukan ditolak dengan pesan yang jelas.", async () => {
    await sv.goto(`${URL}/barang`); await sv.getByRole("button", { name: "Tambah barang" }).click(); const d = sv.getByRole("dialog");
    await sv.waitForFunction(() => document.querySelector("#form-barang input")?.value);
    await d.getByLabel(/^Kode barang/).fill("BRG-0001"); await d.getByLabel(/^Nama barang/).fill("Barang Ganda"); await d.getByLabel(/^Kategori/).selectOption({ label: "Minuman" }); await d.getByLabel(/^Stok minimum/).fill("-1");
    await d.getByRole("button", { name: "Simpan barang" }).click(); const a = await teks(sv, /tidak boleh negatif/); await foto(sv, "U-05");
    await d.getByLabel(/^Stok minimum/).fill("5"); await d.getByRole("button", { name: "Simpan barang" }).click(); const c = await teks(sv, /sudah ada/);
    const n = await satu("SELECT COUNT(*) n FROM barang WHERE nama_barang='Barang Ganda'"); return [Number(n.n) === 0, `Ditolak dengan pesan "${a}" dan "${c}"`];
  });
  let y4m;
  await uji("U-06", "KF-02", "Supervisor memilih BRG-0001 lalu menekan Cetak label.", "Label Code 128 tampil dengan kode yang benar.", async () => {
    await sv.goto(`${URL}/barang`); await sv.getByRole("row", { name: /BRG-0001/ }).getByLabel("Pilih baris").check(); await sv.getByRole("button", { name: /Cetak label \(1\)/ }).click();
    await sv.locator("svg text", { hasText: "BRG-0001" }).waitFor();
    // label yang sama dijadikan gambar kamera tiruan untuk U-10
    const Y = await sv.evaluate(async () => {
      const svg = [...document.querySelectorAll("svg")].find((s) => s.textContent.includes("BRG-0001")), k = svg.cloneNode(true);
      k.setAttribute("xmlns", "http://www.w3.org/2000/svg"); const w = parseFloat(svg.getAttribute("width")), h = parseFloat(svg.getAttribute("height"));
      const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(k)); await img.decode();
      const c = document.createElement("canvas"); c.width = 640; c.height = 480; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 640, 480); g.imageSmoothingEnabled = false;
      const s = Math.floor(440 / w * 1) || 2; g.drawImage(img, (640 - w * s) / 2, (480 - h * s) / 2, w * s, h * s); const d = g.getImageData(0, 0, 640, 480).data; const o = []; for (let i = 0; i < d.length; i += 4) o.push(d[i]); return o;
    });
    y4m = path.join(os.tmpdir(), "sipagu-label.y4m"); const bingkai = Buffer.concat([Buffer.from("FRAME\n"), Buffer.from(Y), Buffer.alloc(640 * 480 / 2, 128)]);
    fs.writeFileSync(y4m, Buffer.concat([Buffer.from("YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420jpeg\n"), ...Array(10).fill(bingkai)]));
    return [true, "Label Code 128 berisi kode BRG-0001 dan nama barang tampil, siap dicetak."];
  });
  await uji("U-07", "KF-02", "Supervisor mencoba menghapus lokasi DOCK-IN melalui antarmuka dan API.", "Lokasi sistem tidak dapat dihapus.", async () => {
    await sv.goto(`${URL}/lokasi`); await sv.getByText("DOCK-IN").first().waitFor(); const n = await sv.getByRole("button", { name: "Hapus DOCK-IN" }).count(); const id = (await satu("SELECT id_lokasi i FROM lokasi WHERE kode_lokasi='DOCK-IN'")).i;
    const r = await api(sv, "DELETE", `/api/lokasi/${id}`); return [n === 0 && r.s >= 400, `Tombol hapus tidak tersedia; API membalas status ${r.s}: "${r.b.message}"`];
  });
  await uji("U-08", "KF-03", "Supervisor membuat akun operator.uji, lalu akun itu dipakai login. Setelah itu akun dinonaktifkan.", "Akun dapat dipakai, lalu tidak dapat login setelah nonaktif.", async () => {
    await sv.goto(`${URL}/pengguna`); await sv.getByRole("button", { name: "Tambah pengguna" }).click(); const d = sv.getByRole("dialog"); await formPenggunaSiap(sv);
    await d.getByLabel(/^Nama lengkap/).fill("Operator Uji"); await d.getByLabel(/^Nama pengguna/).fill("operator.uji"); await d.getByLabel(/^Kata sandi awal/).fill("Uji12345"); await d.getByRole("button", { name: "Simpan" }).click(); await teks(sv, "Pengguna berhasil ditambahkan.");
    const p = await masuk(b, "operator.uji", "Uji12345", HP); await teks(p, "Penerimaan Barang"); await p.context().close();
    await sv.getByRole("button", { name: "Ubah Operator Uji" }).click(); await sv.waitForFunction(() => document.querySelector("#form-pengguna input[type=checkbox]")?.checked); await d.getByLabel(/^Akun aktif/).uncheck(); await d.getByRole("button", { name: "Simpan" }).click(); await teks(sv, "Data pengguna berhasil diperbarui.");
    const q = await masuk(b, "operator.uji", "Uji12345", HP); const t = await teks(q, /dinonaktifkan/); await q.context().close(); return [true, `Akun baru berhasil login; setelah nonaktif ditolak dengan pesan "${t}"`];
  });
  await uji("U-09", "KF-03", "Supervisor membuat akun dengan kata sandi 7 karakter (1234567).", "Akun ditolak dengan pesan panjang minimum.", async () => {
    await sv.goto(`${URL}/pengguna`); await sv.getByRole("button", { name: "Tambah pengguna" }).click(); const d = sv.getByRole("dialog"); await formPenggunaSiap(sv);
    await d.getByLabel(/^Nama lengkap/).fill("Uji Sandi"); await d.getByLabel(/^Nama pengguna/).fill("uji.sandi"); await d.getByLabel(/^Kata sandi awal/).fill("1234567"); await d.getByRole("button", { name: "Simpan" }).click();
    const t = await teks(sv, /minimal 8 karakter\.$/); const n = await satu("SELECT COUNT(*) n FROM pengguna WHERE username='uji.sandi'"); return [Number(n.n) === 0, `Ditolak dengan pesan "${t}"`];
  });
  const SJ = { no: "SJ-UJI-01", mitra: "Pemasok Uji" }, SO = { no: "SO-UJI-01", mitra: "Pelanggan Uji" };
  await uji("U-10", "KF-04", "Operator mengarahkan kamera ke label BRG-0001 hasil U-06 (kamera tiruan peramban).", "Kode terbaca dan nama barang terisi otomatis.", async () => {
    const k = await chromium.launch({ ...opsiChrome, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${y4m}`] });
    try {
      const p = await masuk(k, "operator1", SANDI.operator1, HP); await teks(p, "Penerimaan Barang"); await bukaAktivitas(p, "penerimaan", { no: "SJ-UJI-00", mitra: "Pemasok Uji" });
      await tidur(900); await foto(p, "U-10a").catch(() => {}); const t = await teks(p, "Beras Premium 5 kg", 15000); await foto(p, "U-10"); return [true, `Label terbaca; kolom barang terisi "${t}" (BRG-0001) tanpa pengetikan.`];
    } finally { await k.close(); }
  });
  await uji("U-11", "KF-04", "Operator memasukkan kode BRG-9999 yang tidak terdaftar.", "Kode ditolak dan kolom barang tetap kosong.", async () => {
    await bukaAktivitas(op, "penerimaan", SJ); await kode(op, "BRG-9999"); const t = await teks(op, /tidak terdaftar/); await foto(op, "U-11"); return [await op.locator("#jumlah").count() === 0, `Muncul pesan "${t}"; formulir jumlah tidak terbuka.`];
  });
  await uji("U-12", "KF-05", "Operator mencatat penerimaan 60 BRG-0001 pada dokumen SJ-UJI-01.", "Aktivitas tersimpan dan stok DOCK-IN menjadi 60.", async () => {
    await catat(op, "penerimaan", ["BRG-0001"], 60, SJ); await foto(op, "U-12"); const n = await stok("BRG-0001", "DOCK-IN"); return [n === 60, `Data tersimpan; stok BRG-0001 di DOCK-IN menjadi ${n}.`];
  });
  await uji("U-13", "KF-05", "Operator membuat dokumen penerimaan baru dengan nomor SJ-UJI-01 yang sudah dipakai.", "Dokumen ditolak.", async () => {
    await op.evaluate(() => sessionStorage.clear()); await op.goto(`${URL}/aktivitas/penerimaan`); await op.getByRole("button", { name: "Buat dokumen baru" }).click(); await op.getByLabel(/^Nomor surat jalan/).fill("SJ-UJI-01"); await op.getByLabel(/^Nama pemasok/).fill("Pemasok Lain");
    await op.getByRole("button", { name: "Mulai mencatat" }).click(); const t = await teks(op, /sudah terdaftar/); return [true, `Ditolak dengan pesan "${t}"`];
  });
  await uji("U-14", "KF-06", "Operator menempatkan 60 BRG-0001 dari DOCK-IN ke rak A-01-1.", "Stok DOCK-IN 0 dan stok A-01-1 menjadi 60.", async () => {
    await catat(op, "penempatan", ["BRG-0001", "A-01-1"], 60); const a = await stok("BRG-0001", "DOCK-IN"), c = await stok("BRG-0001", "A-01-1"); return [a === 0 && c === 60, `Stok DOCK-IN ${a}, stok A-01-1 ${c}.`];
  });
  await uji("U-15", "KF-06", "Operator menerima 50 BRG-0002, lalu menempatkan 50 unit ke A-01-1 (terisi 60 dari kapasitas 100).", "Ditolak karena kapasitas tidak cukup; stok tidak berubah.", async () => {
    await catat(op, "penerimaan", ["BRG-0002"], 50, SJ); await op.goto(`${URL}/aktivitas/penempatan`); await kode(op, "BRG-0002"); await op.getByText("BRG-0002", { exact: true }).last().waitFor(); await kode(op, "A-01-1"); await op.locator("#jumlah").fill("50"); await op.getByRole("button", { name: "Kirim", exact: true }).click();
    const t = await teks(op, /Kapasitas A-01-1 tidak cukup/); await foto(op, "U-15"); const n = await stok("BRG-0002", "DOCK-IN"); return [n === 50, `Ditolak dengan pesan "${t}" Stok DOCK-IN tetap ${n}.`];
  });
  await uji("U-16", "KF-07", "Operator mengambil 15 BRG-0001 dari A-01-1, lalu mengirimkannya dengan dokumen SO-UJI-01.", "Stok A-01-1 menjadi 45 dan DOCK-OUT kembali 0.", async () => {
    await catat(op, "pengambilan", ["A-01-1", "BRG-0001"], 15, SO); const m = await stok("BRG-0001", "DOCK-OUT"); await catat(op, "pengiriman", ["BRG-0001"], 15, SO);
    const a = await stok("BRG-0001", "A-01-1"), c = await stok("BRG-0001", "DOCK-OUT"); return [m === 15 && a === 45 && c === 0, `Setelah pengambilan DOCK-OUT ${m}; setelah pengiriman A-01-1 ${a} dan DOCK-OUT ${c}.`];
  });
  await uji("U-17", "KF-07", "Operator mengambil 46 BRG-0001 dari A-01-1 (stok 45) melalui antarmuka dan API.", "Ditolak; stok tidak berubah.", async () => {
    await bukaAktivitas(op, "pengambilan", SO); await kode(op, "A-01-1"); await op.getByText("A-01-1", { exact: true }).last().waitFor(); await kode(op, "BRG-0001"); await op.locator("#jumlah").fill("46"); const t = await teks(op, /melebihi stok/); await foto(op, "U-17");
    const mati = await op.getByRole("button", { name: "Kirim", exact: true }).isDisabled(); const id = (await satu("SELECT id_dokumen i FROM dokumen WHERE no_dokumen='SO-UJI-01'")).i;
    const r = await api(op, "POST", "/api/aktivitas", { jenis_aktivitas: "pengambilan", kode_barang: "BRG-0001", kode_lokasi_asal: "A-01-1", jumlah: 46, id_dokumen: id }); const n = await stok("BRG-0001", "A-01-1");
    return [mati && r.s === 409 && n === 45, `Tombol Kirim tidak aktif ("${t}"); API membalas ${r.s}: "${r.b.message}" Stok tetap ${n}.`];
  });
  await uji("U-18", "KF-08", "Operator memindahkan 10 BRG-0001 dari A-01-1 ke B-01-1.", "Stok A-01-1 menjadi 35 dan B-01-1 menjadi 10.", async () => {
    await catat(op, "mutasi", ["A-01-1", "BRG-0001", "B-01-1"], 10); const a = await stok("BRG-0001", "A-01-1"), c = await stok("BRG-0001", "B-01-1"); return [a === 35 && c === 10, `Stok A-01-1 ${a}, stok B-01-1 ${c}.`];
  });
  await uji("U-19", "KF-08", "Operator memilih rak asal dan rak tujuan yang sama (A-01-1).", "Ditolak dengan pesan kesalahan.", async () => {
    await op.goto(`${URL}/aktivitas/mutasi`); for (const k of ["A-01-1", "BRG-0001"]) { await kode(op, k); await op.getByText(k, { exact: true }).last().waitFor(); } await kode(op, "A-01-1"); const t = await teks(op, /tidak boleh sama/); return [true, `Ditolak dengan pesan "${t}"`];
  });
  await uji("U-20", "KF-09", "Operator melakukan stock opname B-01-1: hasil hitung 10 (sama dengan sistem), lalu A-01-1: hasil hitung 33 (sistem 35).", "Tanpa selisih pada B-01-1; selisih -2 pada A-01-1 dan stok disesuaikan.", async () => {
    await catat(op, "opname", ["B-01-1", "BRG-0001"], 10); await catat(op, "opname", ["A-01-1", "BRG-0001"], 33);
    const [r] = await db.query("SELECT jumlah-jumlah_sistem s FROM aktivitas WHERE jenis_aktivitas='opname' ORDER BY id_aktivitas"); const n = await stok("BRG-0001", "A-01-1"); return [r[0].s === 0 && r[1].s === -2 && n === 33, `Selisih tercatat ${r[0].s} dan ${r[1].s}; stok A-01-1 menjadi ${n}.`];
  });
  await uji("U-21", "KF-09", "Operator memindai DOCK-IN sebagai lokasi stock opname.", "Ditolak karena bukan rak penyimpanan.", async () => {
    await op.goto(`${URL}/aktivitas/opname`); await kode(op, "DOCK-IN"); const t = await teks(op, /bukan rak penyimpanan/); return [true, `Ditolak dengan pesan "${t}"`];
  });
  await uji("U-22", "KF-10", "Dashboard supervisor dibiarkan terbuka, lalu operator menerima 7 BRG-0003.", "Aktivitas tampil di umpan tanpa memuat ulang halaman.", async () => {
    await sv.goto(URL); await teks(sv, "Umpan aktivitas"); await sv.evaluate(() => { window.__tanda = 1; }); await tidur(600); const t0 = Date.now(); const tunggu = sv.getByText("Gula Pasir 1 kg").first().waitFor({ timeout: 8000 });
    await catat(op, "penerimaan", ["BRG-0003"], 7, SJ); await tunggu; const tetap = await sv.evaluate(() => window.__tanda === 1); await foto(sv, "U-22"); return [tetap, "Baris Gula Pasir 1 kg muncul di umpan aktivitas tanpa pemuatan ulang halaman."];
  });
  await uji("U-23", "KF-10", "Lima permintaan pengambilan 8 BRG-0001 dari A-01-1 (stok 33) dikirim bersamaan melalui API.", "Hanya empat yang diterima dan stok tidak negatif.", async () => {
    const id = (await satu("SELECT id_dokumen i FROM dokumen WHERE no_dokumen='SO-UJI-01'")).i; const r = await Promise.all(Array.from({ length: 5 }, () => api(op, "POST", "/api/aktivitas", { jenis_aktivitas: "pengambilan", kode_barang: "BRG-0001", kode_lokasi_asal: "A-01-1", jumlah: 8, id_dokumen: id })));
    const ok = r.filter((x) => x.s === 201).length, n = await stok("BRG-0001", "A-01-1"); return [ok === 4 && n === 1, `${ok} permintaan diterima, ${5 - ok} ditolak; stok akhir A-01-1 ${n}.`];
  });
  await uji("U-24", "KF-11", "Memeriksa peringatan setelah selisih stock opname (U-20).", "Peringatan selisih diterima supervisor dan manajer.", async () => {
    await sv.goto(`${URL}/peringatan`); await mj.goto(`${URL}/peringatan`); const t = await teks(sv, /Selisih stock opname di A-01-1/); await teks(mj, /Selisih stock opname di A-01-1/); return [true, `Tampil pada kedua peran: "${t}"`];
  });
  await uji("U-25", "KF-11", "Stok rak BRG-0001 turun ke 11 (minimum 20) melalui empat pengambilan pada U-23.", "Satu peringatan stok minimum muncul, tidak berulang.", async () => {
    await tidur(400); const r = await satu("SELECT COUNT(*) n, MAX(pesan) p FROM peringatan p JOIN barang USING(id_barang) WHERE jenis='stok_minimum' AND kode_barcode='BRG-0001'"); return [Number(r.n) === 1, `${r.n} peringatan: "${r.p}"`];
  });
  await uji("U-26", "KF-11", "BRG-0002 dibiarkan di DOCK-IN melewati ambang uji 1 menit.", "Peringatan penempatan terlambat muncul otomatis.", async () => {
    let r; for (let i = 0; i < 45; i++) { r = await satu("SELECT pesan p FROM peringatan JOIN barang USING(id_barang) WHERE jenis='penempatan_terlambat' AND kode_barcode='BRG-0002'"); if (r) break; await tidur(2000); } return [!!r, r ? `Muncul: "${r.p}"` : "Peringatan tidak muncul dalam 90 detik setelah ambang terlewati."];
  });
  await uji("U-27", "KF-11", "Supervisor menekan Tandai selesai tanpa catatan, lalu mengulang dengan catatan penanganan.", "Tanpa catatan ditolak; dengan catatan berstatus selesai.", async () => {
    const id = (await satu("SELECT id_peringatan i FROM peringatan WHERE jenis='selisih_opname'")).i; await sv.goto(`${URL}/peringatan?id=${id}`); await sv.getByRole("button", { name: "Tandai selesai" }).click(); const t = await teks(sv, /minimal 5 karakter/); await foto(sv, "U-27");
    await sv.getByLabel("Catatan penanganan").fill("Dihitung ulang, 2 karung rusak dipisahkan."); await sv.getByRole("button", { name: "Tandai selesai" }).click(); await teks(sv, /Ditangani Dimas Pratama/);
    const r = await satu("SELECT status, ditangani_oleh d FROM peringatan WHERE id_peringatan=?", [id]); return [r.status === "selesai" && !!r.d, `Tanpa catatan: "${t}" Dengan catatan: status ${r.status}, nama penangan tercatat.`];
  });
  await uji("U-28", "KF-12", "Supervisor memverifikasi SJ-UJI-01 yang masih diproses, lalu setelah operator menekan Selesai.", "Ditolak saat diproses; terverifikasi setelah selesai.", async () => {
    const id = (await satu("SELECT id_dokumen i FROM dokumen WHERE no_dokumen='SJ-UJI-01'")).i; const r = await api(sv, "PATCH", `/api/dokumen/${id}/verifikasi`);
    await bukaAktivitas(op, "penerimaan", SJ); await op.getByRole("button", { name: "Selesai", exact: true }).click(); await op.getByRole("button", { name: "Ya, selesai" }).click(); await teks(op, /ditandai selesai\./);
    await sv.goto(`${URL}/dokumen`); await sv.getByRole("row", { name: /SJ-UJI-01/ }).getByRole("button", { name: "Periksa" }).click(); await foto(sv, "U-28"); await sv.getByRole("button", { name: "Verifikasi dokumen" }).click(); await teks(sv, /SJ-UJI-01 terverifikasi/);
    const s = await satu("SELECT status, id_verifikator v FROM dokumen WHERE id_dokumen=?", [id]); return [r.s === 409 && s.status === "terverifikasi" && !!s.v, `Saat diproses ditolak (status ${r.s}); setelah selesai menjadi ${s.status} dan verifikator tercatat.`];
  });
  await uji("U-29", "KF-13", "Supervisor dan manajer membuka dashboard.", "Kartu KPI, umpan, panel peringatan, grafik, dan status zona tampil.", async () => {
    let ok = true; for (const p of [sv, mj]) { await p.goto(URL); for (const t of ["Umpan aktivitas", "Panel peringatan", "Grafik", "Status zona gudang", "Aktivitas hari ini"]) await teks(p, t).catch(() => { ok = false; }); } return [ok, "Kelima bagian dashboard tampil pada kedua peran."];
  });
  await uji("U-30", "KF-13", "Operator memanggil API dashboard dan laporan.", "Akses ditolak.", async () => { const a = await api(op, "GET", "/api/dashboard"), c = await api(op, "GET", "/api/laporan"); return [a.s === 403 && c.s === 403, `API dashboard membalas ${a.s} dan API laporan ${c.s}: "${a.b.message}"`]; });
  await uji("U-31", "KF-14", "Manajer membuka Laporan dan KPI, lalu mengunduh PDF dan Excel periode 7 hari.", "Kedua berkas terunduh dan dapat dibuka.", async () => {
    await mj.goto(`${URL}/laporan`); await teks(mj, "Rekap jumlah aktivitas per hari"); const berkas = [];
    for (const n of [/PDF/, /Excel/]) { const [d] = await Promise.all([mj.waitForEvent("download"), mj.getByRole("link", { name: n }).or(mj.locator("a", { hasText: n })).first().click()]); const f = path.join(KELUARAN, d.suggestedFilename()); await d.saveAs(f); berkas.push([d.suggestedFilename(), fs.readFileSync(f).subarray(0, 4).toString("latin1")]); }
    return [berkas[0][1] === "%PDF" && berkas[1][1].startsWith("PK"), `Terunduh ${berkas.map((x) => x[0]).join(" dan ")} dengan format yang sah.`];
  });
  await uji("U-32", "KF-14", "Manajer meminta laporan dengan tanggal akhir sebelum tanggal awal.", "Ditolak dengan pesan kesalahan.", async () => {
    const r = await api(mj, "GET", "/api/laporan?dari=2026-12-20&sampai=2026-12-10"); return [r.s === 400, `API membalas ${r.s}: "${r.b.message}"`];
  });
  await uji("U-33", "KF-15", "Supervisor mengoreksi satu pengambilan 8 BRG-0001 dari halaman Aktivitas.", "Aktivitas penyesuaian dibuat, stok kembali, catatan asal tetap ada.", async () => {
    const a = await satu("SELECT id_aktivitas i FROM aktivitas WHERE jenis_aktivitas='pengambilan' ORDER BY id_aktivitas DESC LIMIT 1"); const s0 = await stok("BRG-0001", "A-01-1");
    await sv.goto(`${URL}/aktivitas`); await sv.getByLabel(/^Jenis/).first().selectOption("pengambilan"); await tidur(500); await sv.getByRole("button", { name: "Koreksi", exact: true }).first().click(); await foto(sv, "U-33"); await sv.getByRole("button", { name: "Ya, koreksi" }).click(); await teks(sv, /Koreksi tersimpan/);
    const s1 = await stok("BRG-0001", "A-01-1"), r = await satu("SELECT COUNT(*) n FROM aktivitas WHERE id_aktivitas_ref=?", [a.i]), o = await satu("SELECT jumlah FROM aktivitas WHERE id_aktivitas=?", [a.i]); return [s1 === s0 + 8 && Number(r.n) === 1 && o.jumlah === 8, `Stok A-01-1 kembali dari ${s0} menjadi ${s1}; catatan asal tetap tersimpan dan bertanda dikoreksi.`];
  });
  await uji("U-34", "KF-15", "Supervisor mengoreksi aktivitas yang sama untuk kedua kalinya; operator mencoba mengoreksi.", "Keduanya ditolak.", async () => {
    const i = (await satu("SELECT id_aktivitas_ref i FROM aktivitas WHERE id_aktivitas_ref IS NOT NULL LIMIT 1")).i; const r = await api(sv, "POST", `/api/aktivitas/${i}/koreksi`), o = await api(op, "POST", `/api/aktivitas/${i}/koreksi`); return [r.s === 409 && o.s === 403, `Supervisor: ${r.s} "${r.b.message}" Operator: ${o.s} "${o.b.message}"`];
  });
  await uji("U-35", "KNF-02", "Memeriksa penyimpanan kata sandi pada tabel pengguna.", "Kata sandi tersimpan sebagai hash bcrypt.", async () => { const [r] = await db.query("SELECT password_hash h FROM pengguna"); return [r.every((x) => /^\$2[aby]\$/.test(x.h)), `${r.length} dari ${r.length} akun tersimpan sebagai hash bcrypt.`]; });
  await uji("U-36", "KNF-07", "Server dihentikan saat dashboard terbuka, lalu dijalankan kembali.", "Koneksi tersambung ulang tanpa memuat ulang halaman.", async () => {
    await sv.goto(URL); await teks(sv, "Terhubung"); await sv.evaluate(() => { window.__tanda = 2; }); await matikan(); const t = await teks(sv, /Menyambung/); await nyalakan(); await sv.getByText("Terhubung", { exact: true }).first().waitFor({ timeout: 20000 }); return [await sv.evaluate(() => window.__tanda === 2), `Indikator berubah menjadi "${t}" lalu "Terhubung" kembali secara otomatis.`];
  });
  await uji("U-37", "KF-01", "Pengguna sah login 11 kali berturut-turut dari satu perangkat.", "Seluruh login diterima karena kata sandinya benar.", async () => {
    await matikan(); await nyalakan(); const s = []; for (let i = 0; i < 11; i++) s.push((await api(mj, "POST", "/api/auth/login", { username: "manajer", password: SANDI.manajer })).s);
    const ok = s.filter((x) => x === 200).length; return [ok === 11, `${ok} dari 11 login diterima${ok < 11 ? `; login ke-${s.findIndex((x) => x !== 200) + 1} ditolak dengan status ${s.find((x) => x !== 200)}` : ""}.`];
  });
  await uji("U-38", "KF-01", "Login dengan kata sandi salah 11 kali berturut-turut.", "Percobaan ke-11 dibatasi.", async () => {
    await matikan(); await nyalakan(); const s = []; for (let i = 0; i < 11; i++) s.push((await api(mj, "POST", "/api/auth/login", { username: "manajer", password: "salah" })).s); return [s.slice(0, 10).every((x) => x === 401) && s[10] === 429, `Sepuluh percobaan pertama ditolak (401) dan percobaan ke-11 dibatasi (${s[10]}).`];
  });

  await b.close();
  const q = (x) => `"${String(x).replace(/"/g, '""')}"`;
  fs.writeFileSync(path.join(KELUARAN, "uji-fungsional.csv"), "\ufeffkode;kebutuhan;langkah;harapan;aktual;status\n" + hasil.map((h) => [h.kode, h.kf, h.langkah, h.harapan, h.aktual, h.status].map(q).join(";")).join("\n") + "\n");
  fs.writeFileSync(path.join(KELUARAN, "uji-fungsional.json"), JSON.stringify(hasil, null, 1));
  const gagal = hasil.filter((h) => h.status === "Gagal").length;
  console.log(`\n${hasil.length - gagal} lulus, ${gagal} gagal dari ${hasil.length} kasus uji.`);
}
main().catch((e) => { console.error("Uji fungsional berhenti:", e.message); process.exitCode = 1; }).finally(async () => { await matikan(); await db?.end(); process.exit(); });
