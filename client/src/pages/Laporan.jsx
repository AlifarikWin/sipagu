import { useEffect, useState } from "react";
import { Clock3, FileDown, FileSpreadsheet, Gauge, PackageCheck, ScanLine, Target } from "lucide-react";
import { api } from "../lib/api";
import { angka, hariIni } from "../lib/format";
import { JENIS } from "../lib/jenis";
import { Card, EmptyState, Input, PageHeader, Select, Spinner } from "../components/ui";

const geser = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const PRESET = [
  { id: "hari", label: "Hari ini", r: () => [hariIni(), hariIni()] },
  { id: "minggu", label: "7 hari terakhir", r: () => [iso(geser(-6)), hariIni()] },
  { id: "bulan", label: "30 hari terakhir", r: () => [iso(geser(-29)), hariIni()] },
  { id: "bulanini", label: "Bulan ini", r: () => { const d = new Date(); return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), hariIni()]; } },
  { id: "kustom", label: "Pilih tanggal" },
];
const WARNA = { penerimaan: "bg-emerald-500", penempatan: "bg-blue-500", pengambilan: "bg-amber-500", pengiriman: "bg-violet-500", mutasi: "bg-slate-400", opname: "bg-rose-500", penyesuaian: "bg-slate-300" };
const tglPendek = (s) => { const [, m, d] = s.split("-"); return `${d}/${m}`; };

function Kpi({ icon: Icon, label, nilai, satuan, dasar, target, baik }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-sm text-slate-500"><Icon className="h-4 w-4" /> {label}</div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className={`text-2xl font-semibold tabular-nums ${nilai == null ? "text-slate-300" : "text-slate-900"}`}>{nilai == null ? "–" : angka(nilai)}</span>
        {nilai != null && <span className="text-sm text-slate-500">{satuan}</span>}
      </div>
      <p className="mt-1 text-xs text-slate-500">{dasar}</p>
      {target != null && (
        <p className={`mt-1 text-xs font-medium ${nilai == null ? "text-slate-400" : baik ? "text-emerald-700" : "text-amber-700"}`}>
          <Target className="mr-1 inline h-3 w-3" />Target {angka(target)} {satuan}{nilai != null && (baik ? " · tercapai" : " · belum tercapai")}
        </p>
      )}
    </Card>
  );
}

function Tren({ L }) {
  const kol = L.kolom.map((k) => k.id);
  const max = Math.max(1, ...L.rekap.map((r) => r.total));
  const banyak = L.rekap.length > 16;
  return (
    <div>
      <div className="flex h-48 items-end gap-1" role="img" aria-label="Grafik tren jumlah aktivitas harian">
        {L.rekap.map((r) => (
          <div key={r.tanggal} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
            <div className="flex flex-col-reverse overflow-hidden rounded-t" style={{ height: `${(r.total / max) * 100}%` }}>
              {kol.map((j) => r[j] > 0 && <div key={j} className={WARNA[j]} style={{ height: `${(r[j] / r.total) * 100}%` }} />)}
            </div>
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white group-hover:block">
              {tglPendek(r.tanggal)} · {r.total} aktivitas
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1 border-t border-slate-200 pt-1">
        {L.rekap.map((r, i) => <div key={r.tanggal} className="flex min-w-0 flex-1 justify-center text-[10px] tabular-nums text-slate-400">{!banyak || i % Math.ceil(L.rekap.length / 6) === 2 ? <span className="whitespace-nowrap">{tglPendek(r.tanggal)}</span> : ""}</div>)}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
        {L.kolom.map((k) => <span key={k.id} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${WARNA[k.id]}`} />{k.label}</span>)}
      </div>
    </div>
  );
}

/** Laporan dan KPI untuk manajer (Gambar 3.14, KF-14). */
export default function Laporan() {
  const [preset, setPreset] = useState("minggu");
  const [rentang, setRentang] = useState(PRESET[1].r());
  const [jenis, setJenis] = useState("");
  const [L, setL] = useState(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [dari, sampai] = rentang;

  useEffect(() => {
    if (!dari || !sampai) return;
    if (sampai < dari) { setErr("Tanggal akhir tidak boleh sebelum tanggal awal."); return; }
    setLoading(true); setErr("");
    api.get("/api/laporan", { dari, sampai, jenis }).then((r) => setL(r.data)).catch((e) => setErr(e.message)).finally(() => setLoading(false));
  }, [dari, sampai, jenis]);

  const unduh = (format) => `/api/laporan?${new URLSearchParams({ dari, sampai, ...(jenis ? { jenis } : {}), format })}`;
  const k = L?.kpi, t = k?.target;

  return (
    <>
      <PageHeader title="Laporan dan KPI" description="Indikator kinerja dan rekap aktivitas gudang per periode. Laporan dapat diunduh dalam format PDF atau Excel." />
      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="min-w-0 flex-1">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Periode</span>
            <div className="flex flex-wrap gap-1.5">
              {PRESET.map((p) => (
                <button key={p.id} onClick={() => { setPreset(p.id); if (p.r) setRentang(p.r()); }}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium ${preset === p.id ? "bg-blue-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{p.label}</button>
              ))}
            </div>
            {preset === "kustom" && (
              <div className="mt-3 grid max-w-md grid-cols-2 gap-2">
                <Input label="Dari" type="date" value={dari} max={sampai} onChange={(e) => setRentang([e.target.value, sampai])} />
                <Input label="Sampai" type="date" value={sampai} min={dari} max={hariIni()} onChange={(e) => setRentang([dari, e.target.value])} />
              </div>
            )}
          </div>
          <div className="w-full lg:w-56">
            <Select label="Jenis aktivitas" value={jenis} onChange={(e) => setJenis(e.target.value)}>
              <option value="">Semua aktivitas</option>
              {JENIS.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
              <option value="penyesuaian">Penyesuaian (koreksi)</option>
            </Select>
          </div>
          <div className="flex gap-2">
            <a href={err ? undefined : unduh("pdf")} aria-disabled={!!err} className={`inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 ${err ? "pointer-events-none opacity-50" : ""}`}><FileDown className="h-4 w-4" /> Unduh PDF</a>
            <a href={err ? undefined : unduh("xlsx")} aria-disabled={!!err} className={`inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 ${err ? "pointer-events-none opacity-50" : ""}`}><FileSpreadsheet className="h-4 w-4" /> Unduh Excel</a>
          </div>
        </div>
      </Card>

      {err ? <Card><EmptyState title="Laporan tidak dapat ditampilkan" message={err} /></Card> : !L || loading && !L ? <Spinner /> : (
        <div className={`space-y-5 ${loading ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi icon={Gauge} label={<><em>Throughput</em> rata-rata</>} nilai={k.throughput_per_jam.nilai} satuan="unit/jam"
              dasar={`${angka(k.throughput_per_jam.unit)} unit dalam ${k.throughput_per_jam.jam_operasional} jam operasional`} target={t.throughput_per_jam} baik={k.throughput_per_jam.nilai >= t.throughput_per_jam} />
            <Kpi icon={Clock3} label={<><em>Dock-to-stock</em> rata-rata</>} nilai={k.dock_to_stock_menit.nilai} satuan="menit"
              dasar={`dari ${angka(k.dock_to_stock_menit.unit)} unit yang ditempatkan`} target={t.dock_to_stock_menit} baik={k.dock_to_stock_menit.nilai <= t.dock_to_stock_menit} />
            <Kpi icon={ScanLine} label={<>Akurasi <em>picking</em></>} nilai={k.akurasi_picking.nilai} satuan="%"
              dasar={`${k.akurasi_picking.dikoreksi} dari ${k.akurasi_picking.total} pengambilan dikoreksi`} target={t.akurasi_picking} baik={k.akurasi_picking.nilai >= t.akurasi_picking} />
            <Kpi icon={PackageCheck} label="Akurasi persediaan" nilai={k.akurasi_persediaan.nilai} satuan="%"
              dasar={`${k.akurasi_persediaan.berselisih} dari ${k.akurasi_persediaan.lokasi} lokasi berselisih saat opname`} target={t.akurasi_persediaan} baik={k.akurasi_persediaan.nilai >= t.akurasi_persediaan} />
          </div>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
            <Card className="min-w-0 p-4">
              <h2 className="mb-4 font-semibold text-slate-900">Tren aktivitas harian</h2>
              {L.total.total === 0 ? <p className="py-16 text-center text-sm text-slate-500">Tidak ada aktivitas pada periode ini.</p> : <Tren L={L} />}
            </Card>
            <Card className="min-w-0 overflow-hidden">
              <div className="border-b border-slate-200 px-4 py-3"><h2 className="font-semibold text-slate-900">Rekap jumlah aktivitas per hari</h2></div>
              <div className="max-h-96 overflow-auto">
                <table className="w-full text-right text-xs tabular-nums sm:text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-[9px] tracking-tight text-slate-500 min-[24rem]:text-[10px] min-[24rem]:tracking-normal sm:text-xs sm:uppercase">
                    <tr>
                      <th className="py-2 pl-2 pr-0.5 text-left sm:px-3 font-semibold">Tanggal</th>
                      {L.kolom.map((c) => <th key={c.id} className="px-px py-2 min-[24rem]:px-0.5 font-semibold last:pr-2 sm:px-2 sm:last:pr-2">{c.id === "opname" ? <em>Opname</em> : c.label}</th>)}
                      <th className="px-px py-2 min-[24rem]:px-0.5 font-semibold last:pr-2 sm:px-2 sm:last:pr-2">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...L.rekap].reverse().map((r) => (
                      <tr key={r.tanggal} className={r.total ? "" : "text-slate-300"}>
                        <td className="py-2 pl-2 pr-0.5 text-left sm:px-3">{tglPendek(r.tanggal)}</td>
                        {L.kolom.map((c) => <td key={c.id} className="px-px py-2 min-[24rem]:px-0.5 last:pr-2 sm:px-2 sm:last:pr-2">{r[c.id] || "–"}</td>)}
                        <td className="px-px py-2 min-[24rem]:px-0.5 font-semibold last:pr-2 sm:px-2 sm:last:pr-2">{r.total}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="sticky bottom-0 border-t-2 border-slate-200 bg-white font-semibold">
                    <tr>
                      <td className="py-2 pl-2 pr-0.5 text-left sm:px-3">Jumlah</td>
                      {L.kolom.map((c) => <td key={c.id} className="px-px py-2 min-[24rem]:px-0.5 last:pr-2 sm:px-2 sm:last:pr-2">{angka(L.total[c.id])}</td>)}
                      <td className="px-px py-2 min-[24rem]:px-0.5 last:pr-2 sm:px-2 sm:last:pr-2">{angka(L.total.total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="p-4">
              <h2 className="font-semibold text-slate-900">Ringkasan peringatan periode ini</h2>
              <ul className="mt-3 space-y-2">
                {L.peringatan.map((p) => (
                  <li key={p.jenis} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <span>{p.jenis === "selisih_opname" ? <>Selisih <em>stock opname</em></> : p.label}</span>
                    <span className="tabular-nums"><strong>{p.jumlah}</strong> <span className="text-slate-500">muncul · {p.selesai} ditangani</span></span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-4">
              <h2 className="font-semibold text-slate-900">Rekap per pencatat</h2>
              {L.per_operator.length === 0 ? <p className="mt-3 text-sm text-slate-500">Tidak ada aktivitas.</p> : (
                <table className="mt-3 w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-1.5 font-semibold">Nama</th><th className="py-1.5 pl-2 text-right font-semibold">Aktivitas</th><th className="py-1.5 pl-2 text-right font-semibold">Terima</th><th className="py-1.5 pl-2 text-right font-semibold">Kirim</th></tr></thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {L.per_operator.map((r) => <tr key={r.nama}><td className="py-1.5">{r.nama}{r.peran !== "operator" && <span className="text-xs text-slate-500"> ({r.peran}, koreksi)</span>}</td><td className="py-1.5 pl-2 text-right">{angka(r.n)}</td><td className="py-1.5 pl-2 text-right">{angka(r.terima)}</td><td className="py-1.5 pl-2 text-right">{angka(r.kirim)}</td></tr>)}
                  </tbody>
                </table>
              )}
            </Card>
          </div>
          <p className="text-xs text-slate-500">Laporan disusun otomatis dari tabel aktivitas dan stok. Definisi indikator mengikuti Tabel 2.11; aktivitas yang sudah dikoreksi tidak dihitung pada <em>throughput</em> dan <em>dock-to-stock</em>.</p>
        </div>
      )}
    </>
  );
}
