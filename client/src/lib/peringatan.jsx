import { ArrowDownToLine, ClipboardX, PackageMinus } from "lucide-react";

export const JENIS_PER = {
  stok_minimum: { label: "Stok minimum", icon: PackageMinus },
  penempatan_terlambat: { label: "Penempatan terlambat", icon: ArrowDownToLine },
  selisih_opname: { label: <>Selisih <em>stock opname</em></>, teks: "Selisih stock opname", icon: ClipboardX },
};
export const TINGKAT = {
  tinggi: { label: "Tinggi", cls: "bg-red-50 text-red-700 ring-red-200", garis: "border-l-red-500" },
  sedang: { label: "Sedang", cls: "bg-amber-50 text-amber-800 ring-amber-200", garis: "border-l-amber-500" },
  info: { label: "Info", cls: "bg-blue-50 text-blue-700 ring-blue-200", garis: "border-l-blue-500" },
};

export function TingkatBadge({ t }) {
  const x = TINGKAT[t] || TINGKAT.info;
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${x.cls}`}>{x.label}</span>;
}

/** Objek peringatan: lokasi untuk selisih opname, dokumen untuk penempatan terlambat, barang untuk stok minimum. */
export const objek = (p) => (p.jenis === "selisih_opname" ? p.kode_lokasi : p.jenis === "penempatan_terlambat" ? (p.no_dokumen || p.kode_barcode) : p.kode_barcode);
