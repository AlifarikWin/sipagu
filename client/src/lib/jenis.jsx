import { PackagePlus, PackageCheck, PackageSearch, Truck, ArrowLeftRight, ClipboardCheck, Undo2 } from "lucide-react";

/** Definisi 6 jenis aktivitas (Tabel 2.2) beserta urutan pemindaian di layar operator. */
export const JENIS = [
  { id: "penerimaan", label: "Penerimaan Barang", pendek: "Terima", desc: "Barang datang dari pemasok", icon: PackagePlus, tone: "green",
    dokumen: "penerimaan", slots: ["barang"], tetap: { tujuan: "DOCK-IN" } },
  { id: "penempatan", label: "Penempatan", pendek: "Tempat", en: "put-away", desc: "Dari area penerimaan ke rak", icon: PackageCheck, tone: "blue",
    slots: ["barang", "tujuan"], tetap: { asal: "DOCK-IN" } },
  { id: "pengambilan", label: "Pengambilan", pendek: "Ambil", en: "picking", desc: "Ambil dari rak sesuai pesanan", icon: PackageSearch, tone: "amber",
    dokumen: "pengiriman", slots: ["asal", "barang"], tetap: { tujuan: "DOCK-OUT" } },
  { id: "pengiriman", label: "Pengiriman", pendek: "Kirim", desc: "Barang keluar dari gudang", icon: Truck, tone: "violet",
    dokumen: "pengiriman", slots: ["barang"], tetap: { asal: "DOCK-OUT" } },
  { id: "mutasi", label: "Mutasi Lokasi", pendek: "Mutasi", desc: "Pindah barang antarrak", icon: ArrowLeftRight, tone: "slate",
    slots: ["asal", "barang", "tujuan"] },
  { id: "opname", label: "Stock Opname", pendek: "Opname", italic: true, desc: "Hitung fisik barang di rak", icon: ClipboardCheck, tone: "red",
    slots: ["lokasi", "barang"] },
];
export const JENIS_MAP = Object.fromEntries(JENIS.map((j) => [j.id, j]));
JENIS_MAP.penyesuaian = { id: "penyesuaian", label: "Penyesuaian", pendek: "Koreksi", icon: Undo2, tone: "slate" };

export const SLOT_LABEL = { barang: "Barang", asal: "Rak asal", tujuan: "Rak tujuan", lokasi: "Lokasi yang dihitung" };
export const DOK_LABEL = { penerimaan: { no: "Nomor surat jalan", mitra: "Nama pemasok" }, pengiriman: { no: "Nomor pesanan", mitra: "Nama pelanggan" } };

export function JenisLabel({ id }) {
  const j = JENIS_MAP[id];
  if (!j) return id;
  return j.italic ? <em>{j.label}</em> : j.label;
}
