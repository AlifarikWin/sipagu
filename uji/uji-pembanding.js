/**
 * Pembanding metode penyajian: WebSocket dan polling pada server serta rangkaian aktivitas yang sama.
 * Latensi = waktu aktivitas diketahui klien - waktu aktivitas disimpan di basis data.
 *   1. npm run db:demo   2. npm start   3. npm run uji:pembanding
 */
const fs = require("fs"), path = require("path");
const config = require("../server/src/config"), { io } = require("socket.io-client");
const U = `http://localhost:${config.port}`, N = 100, JEDA = [2, 5]; // selang polling (detik)
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const masuk = async (username, password) => (await fetch(`${U}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, password }) })).headers.get("set-cookie").split(";")[0];
(async () => {
  const kOp = await masuk("operator1", "Operator123"), kSv = await masuk("supervisor", "Supervisor123");
  const kirim = async (u, b) => (await (await fetch(U + u, { method: "POST", headers: { "content-type": "application/json", cookie: kOp }, body: JSON.stringify(b) })).json()).data;
  const terima = { ws: new Map() }, minta = {}; let jalan = true;
  const sok = io(U, { extraHeaders: { cookie: kSv }, transports: ["websocket"] }); await new Promise((r) => sok.on("connect", r));
  sok.on("aktivitas:baru", (a) => terima.ws.set(a.id_aktivitas, Date.now() - new Date(a.waktu)));
  const poll = JEDA.map(async (s) => { terima[s] = new Map(); minta[s] = 0; while (jalan) { const r = await (await fetch(`${U}/api/aktivitas?limit=100`, { headers: { cookie: kSv } })).json(); minta[s]++; for (const a of r.data) if (!terima[s].has(a.id_aktivitas)) terima[s].set(a.id_aktivitas, Date.now() - new Date(a.waktu)); await tidur(s * 1000); } });
  await tidur(1000);
  const d = await kirim("/api/dokumen", { jenis: "penerimaan", no_dokumen: `UJI-BND-${Date.now().toString(36).toUpperCase()}`, mitra: "Uji pembanding" }), id = [], t0 = Date.now();
  for (let i = 0; i < N; i++) { id.push((await kirim("/api/aktivitas", { jenis_aktivitas: "penerimaan", kode_barang: "BRG-0001", jumlah: 1, id_dokumen: d.id_dokumen })).id_aktivitas); await tidur(200 + Math.random() * 800); }
  const lama = (Date.now() - t0) / 1000; await tidur(6000); jalan = false; sok.close(); await Promise.all(poll);
  const ring = (m) => { const x = id.map((i) => m.get(i)).filter((v) => v != null).sort((a, b) => a - b); return { n: x.length, rata: Math.round(x.reduce((a, b) => a + b, 0) / x.length * 10) / 10, min: x[0], p95: x[Math.ceil(x.length * 0.95) - 1], maks: x.at(-1), bawah2: x.filter((v) => v < 2000).length }; };
  const h = { durasi_detik: Math.round(lama), websocket: ring(terima.ws) }; for (const s of JEDA) h[`polling_${s}_detik`] = { ...ring(terima[s]), permintaan: minta[s] };
  fs.mkdirSync(path.join(__dirname, "..", "hasil-uji"), { recursive: true }); fs.writeFileSync(path.join(__dirname, "..", "hasil-uji", "uji-pembanding.json"), JSON.stringify(h, null, 1)); console.log(h); process.exit();
})();
