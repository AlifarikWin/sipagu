/**
 * Pengukuran latensi siaran (KNF-01, Subbab 4.3.4).
 * Skrip berperan sebagai operator yang mengirim N aktivitas melalui REST API dan sebagai dashboard
 * supervisor yang menerima event aktivitas:baru melalui WebSocket pada laptop yang sama dengan server.
 * Latensi = waktu event diterima dashboard - waktu aktivitas disimpan di basis data.
 *
 *   npm run uji:latensi                      (100 aktivitas ke http://localhost:PORT)
 *   npm run uji:latensi -- --jumlah 200 --jeda 300 --url http://localhost:3000
 *
 * Catatan: skrip menambahkan aktivitas penerimaan sungguhan (1 unit per aktivitas) ke basis data.
 * Jalankan pada data demo atau data uji, lalu kembalikan dengan "npm run db:demo" atau "npm run db:init -- --reset".
 */
const fs = require("fs");
const path = require("path");
const config = require("../src/config");
const { io } = require("socket.io-client");

const arg = (nama, bawaan) => { const i = process.argv.indexOf(`--${nama}`); return i > -1 ? process.argv[i + 1] : bawaan; };
const URL_SERVER = arg("url", `http://localhost:${config.port}`);
const N = Number(arg("jumlah", 100));
const JEDA = Number(arg("jeda", 200));
const BARANG = arg("barang", "BRG-0001");
const akun = {
  operator: [process.env.UJI_OPERATOR || "operator1", process.env.UJI_OPERATOR_SANDI || "Operator123"],
  supervisor: [process.env.UJI_SUPERVISOR || "supervisor", process.env.UJI_SUPERVISOR_SANDI || "Supervisor123"],
};

async function masuk([username, password]) {
  const r = await fetch(`${URL_SERVER}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, password }) });
  if (!r.ok) throw new Error(`Login ${username} gagal (${r.status}). Atur UJI_OPERATOR/UJI_SUPERVISOR beserta kata sandinya bila akun awal sudah diubah.`);
  return r.headers.get("set-cookie").split(";")[0];
}

async function main() {
  console.log(`Uji latensi siaran SIPAGU: ${N} aktivitas ke ${URL_SERVER}, jeda ${JEDA} ms\n`);
  const [kOp, kSv] = await Promise.all([masuk(akun.operator), masuk(akun.supervisor)]);
  const api = (m, u, b) => fetch(`${URL_SERVER}${u}`, { method: m, headers: { "content-type": "application/json", cookie: kOp }, body: b && JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json() }));

  const dashboard = io(URL_SERVER, { extraHeaders: { cookie: kSv }, transports: ["websocket"] });
  await new Promise((res, rej) => { dashboard.on("connect", res); dashboard.on("connect_error", rej); });
  const terima = new Map();
  dashboard.on("aktivitas:baru", (a) => terima.set(a.id_aktivitas, { diterima: Date.now(), a }));

  const dok = await api("POST", "/api/dokumen", { jenis: "penerimaan", no_dokumen: `UJI-LAT-${Date.now().toString(36).toUpperCase()}`, mitra: "Uji latensi" });
  if (dok.status !== 201) throw new Error(dok.body.message);
  const id = dok.body.data.id_dokumen;

  const hasil = [];
  for (let i = 1; i <= N; i++) {
    const r = await api("POST", "/api/aktivitas", { jenis_aktivitas: "penerimaan", kode_barang: BARANG, jumlah: 1, id_dokumen: id });
    if (r.status !== 201) throw new Error(`Aktivitas ke-${i} gagal: ${r.body.message}`);
    hasil.push(r.body.data.id_aktivitas);
    process.stdout.write(`\r  terkirim ${i}/${N}`);
    await new Promise((x) => setTimeout(x, JEDA));
  }
  await new Promise((x) => setTimeout(x, 2500));
  dashboard.close();
  await api("PATCH", `/api/dokumen/${id}/selesai`);

  const baris = hasil.map((idA, i) => {
    const e = terima.get(idA);
    if (!e) return { no: i + 1, id: idA, disimpan: "", disiarkan: "", diterima: "", latensi: null, server: null };
    const simpan = new Date(e.a.waktu).getTime(), siar = new Date(e.a.waktu_siar).getTime();
    return { no: i + 1, id: idA, disimpan: new Date(simpan).toISOString(), disiarkan: new Date(siar).toISOString(), diterima: new Date(e.diterima).toISOString(), latensi: e.diterima - simpan, server: siar - simpan };
  });
  const ok = baris.filter((b) => b.latensi != null).map((b) => b.latensi);
  const urut = [...ok].sort((a, b) => a - b);
  const rata = ok.reduce((s, x) => s + x, 0) / (ok.length || 1);
  const p95 = urut[Math.max(0, Math.ceil(urut.length * 0.95) - 1)];
  const dibawah = ok.filter((x) => x < 2000).length;

  const dir = path.join(__dirname, "..", "..", "hasil-uji");
  fs.mkdirSync(dir, { recursive: true });
  const cap = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const berkas = path.join(dir, `latensi-${cap}.csv`);
  fs.writeFileSync(berkas, "no;id_aktivitas;waktu_disimpan;waktu_disiarkan;waktu_diterima;latensi_ms;proses_server_ms\n" +
    baris.map((b) => [b.no, b.id, b.disimpan, b.disiarkan, b.diterima, b.latensi ?? "tidak diterima", b.server ?? ""].join(";")).join("\n") + "\n");

  console.log(`\n\nHasil pengukuran (${ok.length} dari ${N} event diterima dashboard)`);
  console.log(`  Rata-rata latensi   : ${rata.toFixed(1)} ms`);
  console.log(`  Latensi terkecil    : ${urut[0]} ms`);
  console.log(`  Latensi terbesar    : ${urut[urut.length - 1]} ms`);
  console.log(`  Persentil ke-95     : ${p95} ms`);
  console.log(`  Event < 2 detik     : ${dibawah} dari ${N} (${((dibawah / N) * 100).toFixed(1)}%)`);
  console.log(`  Kesimpulan KNF-01   : ${dibawah === N ? "TERPENUHI" : "BELUM TERPENUHI"}`);
  console.log(`  Data lengkap        : ${path.relative(path.join(__dirname, "..", ".."), berkas)}\n`);
}

main().catch((e) => { console.error("\nUji latensi gagal:", e.message); if (/fetch failed|ECONNREFUSED/.test(e.message + e.cause)) console.error("Pastikan server berjalan (npm start atau npm run dev)."); process.exit(1); });
