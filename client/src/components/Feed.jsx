import { ArrowRight } from "lucide-react";
import { angka, jam } from "../lib/format";
import { JENIS_MAP } from "../lib/jenis";

const TONE = {
  green: "bg-emerald-50 text-emerald-700", blue: "bg-blue-50 text-blue-700", amber: "bg-amber-50 text-amber-800",
  violet: "bg-violet-50 text-violet-700", slate: "bg-slate-100 text-slate-700", red: "bg-red-50 text-red-700",
};

export function JenisChip({ id }) {
  const j = JENIS_MAP[id] || { pendek: id, tone: "slate" };
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ${TONE[j.tone]}`}>{j.icon && <j.icon className="h-3.5 w-3.5" />}{j.pendek}</span>;
}

/** Teks pengganti untuk ujung rute di luar gudang. */
function luar(a, sisi) {
  const j = a.jenis_aktivitas === "penyesuaian" ? a.jenis_ref : a.jenis_aktivitas;
  if (j === "opname") return "selisih opname";
  if (sisi === "asal") return j === "penerimaan" ? "pemasok" : j === "pengiriman" ? "pelanggan" : "–";
  return j === "pengiriman" ? "pelanggan" : j === "penerimaan" ? "pemasok" : "–";
}

export function Rute({ a }) {
  if (a.jenis_aktivitas === "opname") return <span className="font-mono text-xs text-slate-600">{a.lokasi_tujuan}</span>;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-xs text-slate-600">
      {a.lokasi_asal || <span className="font-sans text-slate-400">{luar(a, "asal")}</span>}
      <ArrowRight className="h-3 w-3 text-slate-400" />
      {a.lokasi_tujuan || <span className="font-sans text-slate-400">{luar(a, "tujuan")}</span>}
    </span>
  );
}

export function Jumlah({ a }) {
  if (a.jenis_aktivitas === "opname" && a.jumlah_sistem != null) {
    const d = a.jumlah - a.jumlah_sistem;
    return <span>{angka(a.jumlah)}{d !== 0 && <span className={`ml-1 text-xs ${d < 0 ? "text-red-600" : "text-amber-700"}`}>({d > 0 ? "+" : ""}{d})</span>}</span>;
  }
  return angka(a.jumlah);
}

/** Umpan aktivitas real-time; baris yang baru masuk diberi sorotan sesaat. */
export default function Feed({ rows, baru = new Set(), kosong }) {
  if (!rows.length) return kosong;
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((a) => (
        <li key={a.id_aktivitas} className={`flex items-center gap-3 px-4 py-2.5 transition-colors duration-1000 ${baru.has(a.id_aktivitas) ? "bg-blue-50" : ""}`}>
          <span className="hidden w-16 shrink-0 font-mono text-xs text-slate-500 sm:block">{jam(a.waktu)}</span>
          <JenisChip id={a.jenis_aktivitas} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-slate-900">{a.nama_barang}</span>
            <span className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500"><Rute a={a} /> <span>· {a.operator}</span><span className="font-mono sm:hidden">· {jam(a.waktu)}</span></span>
          </span>
          <span className={`shrink-0 text-right text-sm font-semibold ${a.id_koreksi ? "text-slate-400 line-through" : "text-slate-900"}`}><Jumlah a={a} /></span>
        </li>
      ))}
    </ul>
  );
}
