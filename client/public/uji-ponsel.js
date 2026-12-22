/**
 * Uji latensi dari ponsel (KNF-01).
 * Satu jam (jam ponsel) dipakai untuk awal dan akhir, sehingga tidak perlu menyamakan jam dua perangkat.
 * Latensi = waktu siaran aktivitas:baru diterima ponsel - waktu permintaan dikirim ponsel.
 * Nilainya mencakup pengiriman lewat Wi-Fi, penyimpanan, dan siaran kembali lewat Wi-Fi.
 */
const JUMLAH = 100, JEDA = 300, BATAS_TUNGGU = 10000;
const tombol = document.getElementById("mulai"), hasil = document.getElementById("hasil");
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(metode, alamat, isi) {
  const r = await fetch(alamat, { method: metode, headers: { "content-type": "application/json" }, body: isi && JSON.stringify(isi) });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 401 ? "Belum masuk. Buka halaman utama, masuk sebagai operator, lalu kembali ke halaman ini." : b.message || `Status ${r.status}`);
  return b.data;
}

/** Sambungan WebSocket memakai protokol Socket.IO: "40" = sambung, "42" = event, "2"/"3" = ping/pong. */
function sambung(terima) {
  return new Promise((ok, gagal) => {
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/socket.io/?EIO=4&transport=websocket`);
    ws.onerror = () => gagal(new Error("Koneksi WebSocket gagal."));
    ws.onmessage = ({ data }) => {
      const t = performance.now();
      if (data[0] === "0") ws.send("40");
      else if (data === "2") ws.send("3");
      else if (data.startsWith("44")) gagal(new Error("Koneksi WebSocket ditolak. Masuk ulang sebagai operator."));
      else if (data.startsWith("40")) ok(ws);
      else if (data.startsWith("42")) { const [nama, isi] = JSON.parse(data.slice(2)); if (nama === "aktivitas:baru") terima.set(isi.id_aktivitas, t); }
    };
  });
}

tombol.onclick = async () => {
  tombol.disabled = true;
  try {
    const terima = new Map(), nilai = [];
    let hilang = 0;
    const ws = await sambung(terima);
    const dok = await api("POST", "/api/dokumen", { jenis: "penerimaan", no_dokumen: `UJI-PONSEL-${Date.now().toString(36).toUpperCase()}`, mitra: "Uji latensi ponsel" });
    for (let i = 1; i <= JUMLAH; i++) {
      const t0 = performance.now();
      const a = await api("POST", "/api/aktivitas", { jenis_aktivitas: "penerimaan", kode_barang: "BRG-0001", jumlah: 1, id_dokumen: dok.id_dokumen });
      while (!terima.has(a.id_aktivitas) && performance.now() - t0 < BATAS_TUNGGU) await tidur(5);
      if (terima.has(a.id_aktivitas)) nilai.push(terima.get(a.id_aktivitas) - t0); else hilang++;
      hasil.textContent = `Berjalan: ${i} dari ${JUMLAH}`;
      await tidur(JEDA);
    }
    await api("PATCH", `/api/dokumen/${dok.id_dokumen}/selesai`);
    ws.close();
    nilai.sort((a, b) => a - b);
    const f = (x) => (x == null ? "-" : `${x.toFixed(1).replace(".", ",")} ms`);
    hasil.textContent = [
      "SELESAI. Tangkap layar halaman ini.", "",
      `Waktu           : ${new Date().toLocaleString("id-ID")}`,
      `Alamat          : ${location.host}`,
      `Event diterima  : ${nilai.length} dari ${JUMLAH} (hilang ${hilang})`,
      `Rata-rata       : ${f(nilai.reduce((a, b) => a + b, 0) / (nilai.length || 1))}`,
      `Terkecil        : ${f(nilai[0])}`,
      `Persentil ke-95 : ${f(nilai[Math.ceil(nilai.length * 0.95) - 1])}`,
      `Terbesar        : ${f(nilai[nilai.length - 1])}`,
      `Paling lama 2 s : ${nilai.filter((x) => x <= 2000).length} dari ${JUMLAH}`, "",
      `Perangkat       : ${navigator.userAgent}`,
    ].join("\n");
  } catch (e) { hasil.textContent = `Uji berhenti: ${e.message}`; }
  tombol.disabled = false;
};
