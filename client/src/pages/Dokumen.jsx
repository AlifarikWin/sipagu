import { useState } from "react";
import { FileText } from "lucide-react";
import { useList } from "../lib/useList";
import { useSocketEvent } from "../lib/useSocketEvent";
import { useReconnect } from "../lib/useReconnect";
import { angka, waktuLengkap } from "../lib/format";
import { useAuth } from "../context/AuthContext";
import { Button, Card, DataTable, EmptyState, PageHeader, Pagination, SearchInput, Select, Spinner } from "../components/ui";
import DokumenModal, { StatusDok } from "../components/DokumenModal";

const TAB = [
  { id: "selesai", label: "Menunggu verifikasi" },
  { id: "terbuka", label: "Sedang diproses" },
  { id: "terverifikasi", label: "Terverifikasi" },
  { id: "", label: "Semua" },
];

/** Dokumen penerimaan dan pengiriman beserta statusnya; supervisor memverifikasi dari sini (KF-12). */
export default function Dokumen() {
  const { user } = useAuth();
  const list = useList("/api/dokumen", { status: user.peran === "supervisor" ? "selesai" : "", jenis: "" });
  const [buka, setBuka] = useState(null);
  const p = list.params;
  useSocketEvent("dokumen:status", () => list.reload());
  useReconnect(list.reload);

  const columns = [
    { key: "no", header: "Nomor dokumen", className: "whitespace-nowrap", render: (d) => <span className="font-mono font-medium text-slate-900">{d.no_dokumen}</span> },
    { key: "jenis", header: "Jenis", render: (d) => (d.jenis === "penerimaan" ? "Penerimaan" : "Pengiriman") },
    { key: "mitra", header: "Pemasok / pelanggan", render: (d) => d.mitra },
    { key: "tgl", header: "Tanggal", className: "whitespace-nowrap", render: (d) => waktuLengkap(d.tanggal) },
    { key: "isi", header: "Isi", className: "text-right whitespace-nowrap", render: (d) => `${d.jumlah_aktivitas} baris · ${angka(d.jumlah_unit)} unit` },
    { key: "status", header: "Status", render: (d) => <StatusDok s={d.status} pendek /> },
    { key: "oleh", header: "Pembuat / verifikator", render: (d) => <span className="text-sm">{d.pembuat}{d.verifikator && <span className="block text-xs text-slate-500">diverifikasi {d.verifikator}</span>}</span> },
  ];

  return (
    <>
      <PageHeader title="Dokumen" description="Surat jalan penerimaan dan pesanan pengiriman yang dikerjakan operator. Dokumen yang sudah selesai diverifikasi oleh supervisor." />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {TAB.map((t) => (
          <button key={t.id} onClick={() => list.set({ status: t.id })}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium ${p.status === t.id ? "bg-blue-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>
            {t.label}
          </button>
        ))}
      </div>
      <Card className="overflow-hidden">
        <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-3">
          <SearchInput value={p.q} onChange={(q) => list.set({ q })} placeholder="Cari nomor dokumen atau mitra" className="sm:col-span-2" />
          <Select aria-label="Jenis dokumen" value={p.jenis} onChange={(e) => list.set({ jenis: e.target.value })}>
            <option value="">Semua jenis</option>
            <option value="penerimaan">Penerimaan (surat jalan)</option>
            <option value="pengiriman">Pengiriman (pesanan)</option>
          </Select>
        </div>
        {list.loading && !list.rows.length ? <Spinner /> : list.error ? (
          <EmptyState title="Gagal memuat" message={list.error} action={<Button onClick={list.reload}>Coba lagi</Button>} />
        ) : list.rows.length === 0 ? (
          <EmptyState icon={FileText} title={p.status === "selesai" ? "Tidak ada dokumen yang menunggu verifikasi" : "Tidak ada dokumen"}
            message={p.status === "selesai" ? "Dokumen muncul di sini setelah operator menandainya selesai." : "Tidak ada dokumen yang cocok dengan filter."} />
        ) : (
          <DataTable lebar columns={columns} rows={list.rows} rowKey={(d) => d.id_dokumen} onRowClick={(d) => setBuka(d.id_dokumen)}
            actions={(d) => <Button size="sm" variant={d.status === "selesai" && user.peran === "supervisor" ? "primary" : "secondary"} onClick={() => setBuka(d.id_dokumen)}>
              {d.status === "selesai" && user.peran === "supervisor" ? "Periksa" : "Rincian"}</Button>}
            mobileTitle={(d) => <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="whitespace-nowrap font-mono">{d.no_dokumen}</span><StatusDok s={d.status} pendek /></span>}
            mobileSubtitle={(d) => <>{d.mitra} · {d.jumlah_aktivitas} baris · {waktuLengkap(d.tanggal)}</>} />
        )}
        <Pagination meta={list.meta} onPage={list.setPage} />
      </Card>
      <DokumenModal id={buka} onClose={() => setBuka(null)} onBerubah={list.reload} />
    </>
  );
}
