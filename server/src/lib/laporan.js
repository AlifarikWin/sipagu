/**
 * Modul laporan (KF-14, Gambar 3.14): menyusun data laporan periode tertentu
 * dan mengubahnya menjadi berkas PDF atau Excel.
 */
const PDFDocument = require("pdfkit");
const ExcelJS = require("exceljs");
const { pool } = require("../db");
const kpi = require("./kpi");
const { tglLokal } = require("./util");

const KOLOM_JENIS = [
  ["penerimaan", "Terima"], ["penempatan", "Tempat"], ["pengambilan", "Ambil"], ["pengiriman", "Kirim"],
  ["mutasi", "Mutasi"], ["opname", "Opname"], ["penyesuaian", "Koreksi"],
];
const LABEL_JENIS = {
  penerimaan: "Penerimaan", penempatan: "Penempatan", pengambilan: "Pengambilan", pengiriman: "Pengiriman",
  mutasi: "Mutasi lokasi", opname: "Stock opname", penyesuaian: "Penyesuaian",
};
const LABEL_PER = { stok_minimum: "Stok minimum", penempatan_terlambat: "Penempatan terlambat", selisih_opname: "Selisih stock opname" };
const BATAS_RINCIAN = { pdf: 500, xlsx: 20000 };

const angka = (n) => new Intl.NumberFormat("id-ID").format(n ?? 0);
const dua = (n) => String(n).padStart(2, "0");
const tglIndo = (d) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(d);
const tglPendek = (s) => { const [y, m, d] = s.split("-"); return `${d}/${m}/${y}`; };
const waktuTeks = (d) => { const x = new Date(d); return `${dua(x.getDate())}/${dua(x.getMonth() + 1)}/${x.getFullYear()} ${dua(x.getHours())}.${dua(x.getMinutes())}.${dua(x.getSeconds())}`; };

/** Teks nilai KPI beserta satuannya. */
function nilaiKpi(k) {
  return {
    throughput: k.throughput_per_jam.nilai == null ? "–" : `${angka(k.throughput_per_jam.nilai)} unit/jam`,
    dock: k.dock_to_stock_menit.nilai == null ? "–" : `${angka(k.dock_to_stock_menit.nilai)} menit`,
    picking: k.akurasi_picking.nilai == null ? "–" : `${angka(k.akurasi_picking.nilai)}%`,
    persediaan: k.akurasi_persediaan.nilai == null ? "–" : `${angka(k.akurasi_persediaan.nilai)}%`,
  };
}
function barisKpi(k) {
  const v = nilaiKpi(k), t = k.target;
  const tgt = (x, s) => (x == null ? "Belum ditetapkan" : `${angka(x)}${s}`);
  return [
    ["Throughput per jam", "Produktivitas", v.throughput, `${angka(k.throughput_per_jam.unit)} unit dalam ${k.throughput_per_jam.jam_operasional} jam operasional`, tgt(t.throughput_per_jam, " unit/jam")],
    ["Dock-to-stock time", "Waktu", v.dock, `${angka(k.dock_to_stock_menit.unit)} unit ditempatkan`, tgt(t.dock_to_stock_menit, " menit")],
    ["Akurasi picking", "Kualitas", v.picking, `${k.akurasi_picking.dikoreksi} dari ${k.akurasi_picking.total} pengambilan dikoreksi`, tgt(t.akurasi_picking, "%")],
    ["Akurasi persediaan", "Kualitas", v.persediaan, `${k.akurasi_persediaan.berselisih} dari ${k.akurasi_persediaan.lokasi} lokasi berselisih`, tgt(t.akurasi_persediaan, "%")],
  ];
}

/** Mengumpulkan seluruh data laporan untuk periode [dari, sampai). */
async function susun(p, jenis, opts = {}) {
  const fJenis = jenis ? " AND a.jenis_aktivitas = ?" : "";
  const aJenis = jenis ? [jenis] : [];
  const [k, [harian], [perOperator], [perPeringatan]] = await Promise.all([
    kpi.hitung(p.dari, p.sampai),
    pool.query(
      `SELECT DATE_FORMAT(a.waktu, '%Y-%m-%d') AS tanggal, a.jenis_aktivitas, COUNT(*) AS n, SUM(a.jumlah) AS unit
         FROM aktivitas a WHERE a.waktu >= ? AND a.waktu < ?${fJenis} GROUP BY tanggal, a.jenis_aktivitas`, [p.dari, p.sampai, ...aJenis]),
    pool.query(
      `SELECT p.nama, p.peran, COUNT(*) AS n, SUM(a.jenis_aktivitas = 'penerimaan') AS terima, SUM(a.jenis_aktivitas = 'pengiriman') AS kirim
         FROM aktivitas a JOIN pengguna p ON p.id_pengguna = a.id_pengguna
        WHERE a.waktu >= ? AND a.waktu < ?${fJenis} GROUP BY p.id_pengguna ORDER BY n DESC`, [p.dari, p.sampai, ...aJenis]),
    pool.query(
      `SELECT jenis, COUNT(*) AS n, SUM(status = 'selesai') AS selesai FROM peringatan
        WHERE dibuat_pada >= ? AND dibuat_pada < ? GROUP BY jenis`, [p.dari, p.sampai]),
  ]);

  const kolom = KOLOM_JENIS.filter(([j]) => !jenis || j === jenis);
  const rekap = [];
  for (let d = new Date(p.dari); d < p.sampai; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const t = tglLokal(d);
    const baris = { tanggal: t, total: 0, unit_masuk: 0, unit_keluar: 0 };
    for (const [j] of kolom) baris[j] = 0;
    for (const h of harian.filter((x) => x.tanggal === t)) {
      baris[h.jenis_aktivitas] = Number(h.n);
      baris.total += Number(h.n);
      if (h.jenis_aktivitas === "penerimaan") baris.unit_masuk = Number(h.unit);
      if (h.jenis_aktivitas === "pengiriman") baris.unit_keluar = Number(h.unit);
    }
    rekap.push(baris);
  }
  const total = { tanggal: "Jumlah", total: 0, unit_masuk: 0, unit_keluar: 0 };
  for (const [j] of kolom) total[j] = 0;
  for (const r of rekap) for (const key of Object.keys(total)) if (key !== "tanggal") total[key] += r[key];

  const peringatan = Object.keys(LABEL_PER).map((j) => {
    const r = perPeringatan.find((x) => x.jenis === j);
    return { jenis: j, label: LABEL_PER[j], jumlah: Number(r?.n || 0), selesai: Number(r?.selesai || 0) };
  });

  let rincian = [], rincianTotal = 0;
  if (opts.rincian) {
    const [[{ n }]] = await pool.query(`SELECT COUNT(*) AS n FROM aktivitas a WHERE a.waktu >= ? AND a.waktu < ?${fJenis}`, [p.dari, p.sampai, ...aJenis]);
    rincianTotal = Number(n);
    [rincian] = await pool.query(
      `SELECT a.id_aktivitas, a.waktu, a.jenis_aktivitas, b.kode_barcode, b.nama_barang, b.satuan, la.kode_lokasi AS asal, lt.kode_lokasi AS tujuan,
              a.jumlah, a.jumlah_sistem, a.id_aktivitas_ref, d.no_dokumen, p.nama AS pencatat,
              EXISTS (SELECT 1 FROM aktivitas k WHERE k.id_aktivitas_ref = a.id_aktivitas) AS dikoreksi
         FROM aktivitas a JOIN barang b ON b.id_barang = a.id_barang JOIN pengguna p ON p.id_pengguna = a.id_pengguna
         LEFT JOIN lokasi la ON la.id_lokasi = a.id_lokasi_asal LEFT JOIN lokasi lt ON lt.id_lokasi = a.id_lokasi_tujuan
         LEFT JOIN dokumen d ON d.id_dokumen = a.id_dokumen
        WHERE a.waktu >= ? AND a.waktu < ?${fJenis} ORDER BY a.waktu, a.id_aktivitas LIMIT ?`,
      [p.dari, p.sampai, ...aJenis, opts.rincian]);
  }

  return {
    periode: { dari: p.teksDari, sampai: p.teksSampai, hari: p.hari },
    jenis: jenis || null,
    kolom: kolom.map(([id, label]) => ({ id, label })),
    kpi: k, rekap, total, per_operator: perOperator.map((r) => ({ ...r, n: Number(r.n), terima: Number(r.terima), kirim: Number(r.kirim) })),
    peringatan, rincian, rincian_total: rincianTotal,
  };
}

const judulPeriode = (L) => (L.periode.dari === L.periode.sampai
  ? tglIndo(new Date(`${L.periode.dari}T00:00:00`))
  : `${tglIndo(new Date(`${L.periode.dari}T00:00:00`))} s.d. ${tglIndo(new Date(`${L.periode.sampai}T00:00:00`))}`);
const ruteTeks = (r) => (r.jenis_aktivitas === "opname" ? r.tujuan : `${r.asal || (r.jenis_aktivitas === "penerimaan" ? "Pemasok" : "-")} -> ${r.tujuan || (r.jenis_aktivitas === "pengiriman" ? "Pelanggan" : "-")}`);
const jumlahTeks = (r) => (r.jenis_aktivitas === "opname" && r.jumlah_sistem != null ? `${r.jumlah} (sistem ${r.jumlah_sistem})` : String(r.jumlah));
const ketTeks = (r) => [r.id_aktivitas_ref ? `koreksi #${r.id_aktivitas_ref}` : "", r.dikoreksi ? "dikoreksi" : ""].filter(Boolean).join(", ");

/* ======================= PDF ======================= */
function pdf(L, pembuat) {
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margins: { top: 50, bottom: 55, left: 50, right: 50 }, bufferPages: true,
    info: { Title: `Laporan Aktivitas Gudang ${L.periode.dari} s.d. ${L.periode.sampai}`, Author: "SIPAGU", Subject: "Laporan aktivitas gudang" } });
  const lebar = doc.page.width - 100;
  const kiri = 50;
  const H = "Helvetica", B = "Helvetica-Bold", I = "Helvetica-Oblique";

  doc.font(B).fontSize(15).text("LAPORAN AKTIVITAS GUDANG", { align: "center" });
  doc.font(H).fontSize(10).text("SIPAGU – Sistem Informasi Pemantauan Aktivitas Gudang", { align: "center" });
  doc.moveDown(0.8);
  const info = [
    ["Periode", judulPeriode(L)],
    ["Jenis aktivitas", L.jenis ? LABEL_JENIS[L.jenis] : "Semua aktivitas"],
    ["Disusun oleh", `${pembuat.nama} (${pembuat.peran === "manajer" ? "Manajer Operasional" : "Supervisor Gudang"})`],
    ["Waktu penyusunan", waktuTeks(new Date())],
  ];
  for (const [k, v] of info) {
    const y = doc.y;
    doc.font(H).fontSize(9.5).text(k, kiri, y, { width: 110 });
    doc.text(`: ${v}`, kiri + 110, y, { width: lebar - 110 });
  }
  doc.moveTo(kiri, doc.y + 6).lineTo(kiri + lebar, doc.y + 6).lineWidth(0.8).stroke();
  doc.moveDown(1.2);

  const judul = (t) => {
    if (doc.y > doc.page.height - 140) doc.addPage();
    doc.font(B).fontSize(11).text(t, kiri, doc.y);
    doc.moveDown(0.4);
  };

  /** Tabel sederhana dengan garis, pengulangan kepala tabel di setiap halaman. */
  const tabel = (kolom, baris, o = {}) => {
    const fs = o.fontSize || 8.5, pad = 3.5;
    const lebarKolom = kolom.map((c) => c.w * lebar);
    const tinggiBaris = (sel, font) => Math.max(...sel.map((s, i) => doc.font(font).fontSize(fs).heightOfString(String(s ?? ""), { width: lebarKolom[i] - pad * 2 }))) + pad * 2;
    const gambar = (sel, font, isi) => {
      const h = tinggiBaris(sel, font);
      if (doc.y + h > doc.page.height - doc.page.margins.bottom) { doc.addPage(); if (!isi.kepala) gambar(kolom.map((c) => c.t), B, { kepala: true, warna: true }); }
      const y = doc.y;
      let x = kiri;
      if (isi.warna) doc.rect(kiri, y, lebar, h).fill("#e8e8e8").fillColor("black");
      sel.forEach((s, i) => {
        doc.rect(x, y, lebarKolom[i], h).lineWidth(0.5).strokeColor("#555").stroke();
        doc.font(isi.tebal ? B : font).fontSize(fs).fillColor("black")
          .text(String(s ?? ""), x + pad, y + pad, { width: lebarKolom[i] - pad * 2, align: kolom[i].a || "left" });
        x += lebarKolom[i];
      });
      doc.x = kiri; doc.y = y + h;
    };
    gambar(kolom.map((c) => c.t), B, { kepala: true, warna: true });
    baris.forEach((b) => gambar(b.sel || b, H, { tebal: b.tebal }));
    doc.moveDown(0.9);
  };

  judul("1. Indikator Kinerja Gudang");
  tabel(
    [{ t: "Indikator", w: 0.2 }, { t: "Dimensi", w: 0.13 }, { t: "Nilai", w: 0.15, a: "right" }, { t: "Dasar perhitungan", w: 0.32 }, { t: "Target", w: 0.2 }],
    barisKpi(L.kpi));
  doc.font(I).fontSize(8).text("Indikator dihitung otomatis dari catatan aktivitas. Tanda \"–\" berarti belum ada data pada periode ini.", kiri, doc.y - 6, { width: lebar });
  doc.moveDown(1);

  judul("2. Rekap Aktivitas Harian (jumlah aktivitas)");
  const kol = [{ t: "Tanggal", w: 0.13 }, ...L.kolom.map((c) => ({ t: c.label, w: 0.53 / L.kolom.length, a: "right" })),
    { t: "Total", w: 0.1, a: "right" }, { t: "Unit masuk", w: 0.12, a: "right" }, { t: "Unit keluar", w: 0.12, a: "right" }];
  const sel = (r, tgl) => [tgl, ...L.kolom.map((c) => angka(r[c.id])), angka(r.total), angka(r.unit_masuk), angka(r.unit_keluar)];
  tabel(kol, [...L.rekap.map((r) => sel(r, tglPendek(r.tanggal))), { sel: sel(L.total, "Jumlah"), tebal: true }]);

  judul("3. Ringkasan Peringatan");
  tabel([{ t: "Jenis peringatan", w: 0.5 }, { t: "Muncul", w: 0.25, a: "right" }, { t: "Sudah ditangani", w: 0.25, a: "right" }],
    L.peringatan.map((p) => [p.label, angka(p.jumlah), angka(p.selesai)]));

  judul("4. Rekap per Pencatat");
  tabel([{ t: "Nama", w: 0.4 }, { t: "Peran", w: 0.15 }, { t: "Aktivitas", w: 0.15, a: "right" }, { t: "Penerimaan", w: 0.15, a: "right" }, { t: "Pengiriman", w: 0.15, a: "right" }],
    L.per_operator.length ? L.per_operator.map((r) => [r.nama, r.peran, angka(r.n), angka(r.terima), angka(r.kirim)]) : [["Tidak ada aktivitas", "", "", "", ""]]);

  judul("5. Rincian Aktivitas");
  if (L.rincian_total > L.rincian.length)
    doc.font(I).fontSize(8.5).text(`Ditampilkan ${angka(L.rincian.length)} dari ${angka(L.rincian_total)} aktivitas. Rincian lengkap tersedia pada laporan Excel.`).moveDown(0.4);
  tabel(
    [{ t: "Waktu", w: 0.13 }, { t: "Jenis", w: 0.13 }, { t: "Barang", w: 0.22 }, { t: "Lokasi", w: 0.16 }, { t: "Jumlah", w: 0.09, a: "right" },
      { t: "Dokumen", w: 0.12 }, { t: "Pencatat", w: 0.15 }],
    L.rincian.length ? L.rincian.map((r) => [waktuTeks(r.waktu), LABEL_JENIS[r.jenis_aktivitas] + (ketTeks(r) ? ` (${ketTeks(r)})` : ""),
      `${r.nama_barang} (${r.kode_barcode})`, ruteTeks(r), jumlahTeks(r), r.no_dokumen || "-", r.pencatat]) : [["Tidak ada aktivitas pada periode ini.", "", "", "", "", "", ""]],
    { fontSize: 7.5 });

  const rentang = doc.bufferedPageRange();
  for (let i = 0; i < rentang.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // menulis di area margin tanpa memicu halaman baru
    const y = doc.page.height - 38;
    doc.font(H).fontSize(7.5).fillColor("#444")
      .text("Laporan disusun otomatis oleh SIPAGU dari tabel aktivitas dan stok.", kiri, y, { width: lebar / 2, lineBreak: false })
      .text(`Halaman ${i + 1} dari ${rentang.count}`, kiri + lebar / 2, y, { width: lebar / 2, align: "right", lineBreak: false });
  }
  doc.end();
  return doc;
}

/* ======================= Excel ======================= */
/** ExcelJS menulis tanggal sebagai UTC; komponen waktu lokal dipindahkan apa adanya agar jam di Excel sesuai. */
const excelWaktu = (v) => { const d = new Date(v); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds())); };

async function xlsx(L, pembuat) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SIPAGU"; wb.created = new Date();
  const tebal = { bold: true };
  const kepala = (row) => row.eachCell((c) => {
    c.font = tebal; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8E8E8" } };
    c.border = { bottom: { style: "thin" } }; c.alignment = { vertical: "middle", wrapText: true };
  });

  const s1 = wb.addWorksheet("Ringkasan");
  s1.columns = [{ width: 24 }, { width: 16 }, { width: 18 }, { width: 46 }, { width: 18 }];
  s1.addRow(["LAPORAN AKTIVITAS GUDANG"]).font = { bold: true, size: 14 };
  s1.addRow(["SIPAGU – Sistem Informasi Pemantauan Aktivitas Gudang"]);
  s1.addRow([]);
  s1.addRow(["Periode", judulPeriode(L)]);
  s1.addRow(["Jenis aktivitas", L.jenis ? LABEL_JENIS[L.jenis] : "Semua aktivitas"]);
  s1.addRow(["Disusun oleh", pembuat.nama]);
  s1.addRow(["Waktu penyusunan", waktuTeks(new Date())]);
  s1.addRow([]);
  s1.addRow(["Indikator Kinerja Gudang"]).font = tebal;
  kepala(s1.addRow(["Indikator", "Dimensi", "Nilai", "Dasar perhitungan", "Target"]));
  for (const r of barisKpi(L.kpi)) s1.addRow(r);
  s1.addRow([]);
  s1.addRow(["Ringkasan Peringatan"]).font = tebal;
  kepala(s1.addRow(["Jenis peringatan", "Muncul", "Sudah ditangani"]));
  for (const p of L.peringatan) s1.addRow([p.label, p.jumlah, p.selesai]);
  s1.addRow([]);
  s1.addRow(["Rekap per Pencatat"]).font = tebal;
  kepala(s1.addRow(["Nama", "Peran", "Aktivitas", "Penerimaan", "Pengiriman"]));
  for (const r of L.per_operator) s1.addRow([r.nama, r.peran, r.n, r.terima, r.kirim]);

  const s2 = wb.addWorksheet("Rekap Harian", { views: [{ state: "frozen", ySplit: 1 }] });
  s2.columns = [{ header: "Tanggal", key: "tanggal", width: 13 }, ...L.kolom.map((c) => ({ header: c.label, key: c.id, width: 10 })),
    { header: "Total aktivitas", key: "total", width: 15 }, { header: "Unit masuk", key: "unit_masuk", width: 12 }, { header: "Unit keluar", key: "unit_keluar", width: 12 }];
  kepala(s2.getRow(1));
  for (const r of L.rekap) {
    const [y, m, d] = r.tanggal.split("-").map(Number);
    s2.addRow({ ...r, tanggal: new Date(Date.UTC(y, m - 1, d)) }).getCell("tanggal").numFmt = "dd/mm/yyyy";
  }
  const n = L.rekap.length + 1;
  const akhir = s2.addRow({ tanggal: "Jumlah" });
  akhir.font = tebal;
  for (let c = 2; c <= s2.columnCount; c++) {
    const kol = s2.getColumn(c);
    akhir.getCell(c).value = { formula: `SUM(${kol.letter}2:${kol.letter}${n})`, result: L.total[kol.key] };
  }

  const s3 = wb.addWorksheet("Rincian Aktivitas", { views: [{ state: "frozen", ySplit: 1 }] });
  s3.columns = [
    { header: "ID", key: "id", width: 8 }, { header: "Waktu", key: "waktu", width: 20 }, { header: "Jenis", key: "jenis", width: 15 },
    { header: "Kode barang", key: "kode", width: 13 }, { header: "Nama barang", key: "nama", width: 28 }, { header: "Satuan", key: "satuan", width: 9 },
    { header: "Lokasi asal", key: "asal", width: 12 }, { header: "Lokasi tujuan", key: "tujuan", width: 13 }, { header: "Jumlah", key: "jumlah", width: 9 },
    { header: "Jumlah sistem (opname)", key: "sistem", width: 14 }, { header: "Dokumen", key: "dok", width: 16 }, { header: "Pencatat", key: "oleh", width: 20 },
    { header: "Keterangan", key: "ket", width: 20 },
  ];
  kepala(s3.getRow(1));
  for (const r of L.rincian) {
    const row = s3.addRow({
      id: Number(r.id_aktivitas), waktu: excelWaktu(r.waktu), jenis: LABEL_JENIS[r.jenis_aktivitas], kode: r.kode_barcode, nama: r.nama_barang,
      satuan: r.satuan, asal: r.asal || "", tujuan: r.tujuan || "", jumlah: r.jumlah, sistem: r.jumlah_sistem ?? "", dok: r.no_dokumen || "",
      oleh: r.pencatat, ket: ketTeks(r),
    });
    row.getCell("waktu").numFmt = "dd/mm/yyyy hh:mm:ss";
  }
  if (L.rincian.length) s3.autoFilter = { from: "A1", to: { row: 1, column: s3.columnCount } };
  if (L.rincian_total > L.rincian.length) s3.addRow([`Ditampilkan ${L.rincian.length} dari ${L.rincian_total} aktivitas.`]);
  return wb.xlsx.writeBuffer();
}

module.exports = { susun, pdf, xlsx, BATAS_RINCIAN, LABEL_JENIS };
