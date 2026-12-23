import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { History, RotateCcw, Sparkles, Undo2, X } from "lucide-react";
import { useList } from "../lib/useList";
import { useSocketEvent } from "../lib/useSocketEvent";
import { useReconnect } from "../lib/useReconnect";
import { api } from "../lib/api";
import { angka, hariIni, waktuLengkap } from "../lib/format";
import { JENIS, JENIS_MAP } from "../lib/jenis";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Badge, Button, Card, ConfirmDialog, DataTable, EmptyState, Input, PageHeader, Pagination, SearchInput, Select, Spinner } from "../components/ui";
import { JenisChip, Jumlah, Rute } from "../components/Feed";

/** Uraian pengaruh koreksi agar supervisor paham sebelum menyetujui. */
function uraianKoreksi(a) {
  if (a.jenis_aktivitas === "opname") {
    const s = a.jumlah - a.jumlah_sistem;
    return `Stok ${a.nama_barang} di ${a.lokasi_tujuan} dikembalikan ke jumlah sistem sebelum opname (${s > 0 ? "dikurangi" : "ditambah"} ${Math.abs(s)} ${a.satuan}).`;
  }
  const dari = a.lokasi_tujuan || (a.jenis_aktivitas === "pengiriman" ? "pelanggan" : "–");
  const ke = a.lokasi_asal || (a.jenis_aktivitas === "penerimaan" ? "pemasok" : "–");
  return `${angka(a.jumlah)} ${a.satuan} ${a.nama_barang} dikembalikan dari ${dari} ke ${ke}.`;
}

/** Jejak audit seluruh aktivitas gudang (Subbab 2.5) dengan filter, serta koreksi oleh supervisor (KNF-04). */
export default function AktivitasLog() {
  const { user } = useAuth();
  const toast = useToast();
  const [cari] = useSearchParams();
  const semua = cari.get("semua") === "1";
  const awal = { jenis: "", dari: hariIni(), sampai: hariIni(), operator: "", lokasi: "", id_dokumen: "" };
  const dariUrl = { lokasi: cari.get("lokasi") || "", q: cari.get("q") || "", id_dokumen: cari.get("id_dokumen") || "", ...(semua ? { dari: "", sampai: "" } : {}) };
  const list = useList("/api/aktivitas", { ...awal, ...dariUrl });
  const [operator, setOperator] = useState([]);
  const [baru, setBaru] = useState(0);
  const [koreksi, setKoreksi] = useState(null);
  const [busy, setBusy] = useState(false);
  const p = list.params;
  const bolehKoreksi = user.peran === "supervisor";

  useEffect(() => { api.get("/api/aktivitas/operator").then((r) => setOperator(r.data)).catch(() => {}); }, []);
  useEffect(() => setBaru(0), [list.rows]);
  useSocketEvent("aktivitas:baru", () => setBaru((n) => n + 1));
  useReconnect(list.reload);

  const berubah = p.q || p.jenis || p.operator || p.lokasi || p.id_dokumen || p.dari !== awal.dari || p.sampai !== awal.sampai;
  const reset = () => list.set({ ...awal, q: "" });

  const simpanKoreksi = async () => {
    setBusy(true);
    try {
      await api.post(`/api/aktivitas/${koreksi.id_aktivitas}/koreksi`);
      toast.success("Koreksi tersimpan sebagai aktivitas penyesuaian. Catatan asal tetap disimpan.");
      setKoreksi(null);
      list.reload();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const ket = (a) => (a.jenis_aktivitas === "penyesuaian"
    ? <Badge tone="slate">koreksi #{a.id_aktivitas_ref}</Badge>
    : a.id_koreksi ? <Badge tone="amber">dikoreksi</Badge> : null);
  const columns = [
    { key: "waktu", header: "Waktu", className: "whitespace-nowrap tabular-nums", render: (a) => waktuLengkap(a.waktu) },
    { key: "jenis", header: "Jenis", render: (a) => <span className="flex flex-col items-start gap-1"><JenisChip id={a.jenis_aktivitas} />{ket(a)}</span> },
    { key: "barang", header: "Barang", render: (a) => (
      <div><div className="font-medium text-slate-900">{a.nama_barang}</div><div className="font-mono text-xs text-slate-500">{a.kode_barcode}</div></div>) },
    { key: "rute", header: "Lokasi", render: (a) => <Rute a={a} /> },
    { key: "jumlah", header: "Jumlah", className: "text-right", render: (a) => <span className={a.id_koreksi ? "text-slate-400 line-through" : ""}><Jumlah a={a} /></span> },
    { key: "dok", header: "Dokumen", className: "whitespace-nowrap", render: (a) => a.no_dokumen ? <span className="font-mono text-xs">{a.no_dokumen}</span> : <span className="text-slate-300">–</span> },
    { key: "operator", header: "Pencatat", render: (a) => a.operator },
  ];
  const bisa = (a) => a.jenis_aktivitas !== "penyesuaian" && !a.id_koreksi && !(a.jenis_aktivitas === "opname" && a.jumlah === a.jumlah_sistem);

  return (
    <>
      <PageHeader title="Aktivitas" description={<>Jejak audit seluruh aktivitas yang dicatat. Catatan tidak dapat diubah atau dihapus{bolehKoreksi ? "; kesalahan diperbaiki dengan tombol Koreksi" : ""}.</>} />
      <Card className="overflow-hidden">
        <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
          <SearchInput value={p.q} onChange={(q) => list.set({ q })} placeholder="Cari barang atau nomor dokumen" className="sm:col-span-2" />
          <SearchInput value={p.lokasi} onChange={(lokasi) => list.set({ lokasi })} placeholder="Kode lokasi, mis. A-01-1" />
          <Select aria-label="Jenis aktivitas" value={p.jenis} onChange={(e) => list.set({ jenis: e.target.value })}>
            <option value="">Semua jenis</option>
            {JENIS.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
            <option value="penyesuaian">Penyesuaian (koreksi)</option>
          </Select>
          <Select aria-label="Operator" value={p.operator} onChange={(e) => list.set({ operator: e.target.value })}>
            <option value="">Semua operator</option>
            {operator.map((o) => <option key={o.id_pengguna} value={o.id_pengguna}>{o.nama}</option>)}
          </Select>
          <div className="grid min-w-0 grid-cols-2 items-center gap-2 sm:col-span-2 sm:flex">
            <span className="hidden shrink-0 text-sm text-slate-500 sm:inline">Tanggal</span>
            <div className="min-w-0 flex-1"><Input aria-label="Dari tanggal" type="date" value={p.dari} max={p.sampai || undefined} onChange={(e) => list.set({ dari: e.target.value })} /></div>
            <span className="hidden shrink-0 text-sm text-slate-500 sm:inline">s.d.</span>
            <div className="min-w-0 flex-1"><Input aria-label="Sampai tanggal" type="date" value={p.sampai} min={p.dari || undefined} onChange={(e) => list.set({ sampai: e.target.value })} /></div>
          </div>
          <div className="flex flex-wrap items-center gap-2 empty:hidden sm:col-span-2 lg:col-span-1 lg:justify-end">
            {p.id_dokumen && (
              <button onClick={() => list.set({ id_dokumen: "" })} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-sm text-blue-800">
                Satu dokumen <X className="h-3.5 w-3.5" />
              </button>
            )}
            {berubah && <Button variant="ghost" onClick={reset}><RotateCcw className="h-4 w-4" /> Atur ulang filter</Button>}
          </div>
        </div>

        {baru > 0 && (
          <button onClick={() => (p.page === 1 ? list.reload() : list.setPage(1))}
            className="flex w-full items-center justify-center gap-2 border-b border-blue-100 bg-blue-50 py-2.5 text-sm font-medium text-blue-800 hover:bg-blue-100">
            <Sparkles className="h-4 w-4" /> {baru} aktivitas baru. Klik untuk menampilkan.
          </button>
        )}

        {list.loading && !list.rows.length ? <Spinner /> : list.error ? (
          <EmptyState title="Gagal memuat" message={list.error} action={<Button onClick={list.reload}>Coba lagi</Button>} />
        ) : list.rows.length === 0 ? (
          <EmptyState icon={History} title="Tidak ada aktivitas" message={berubah ? "Tidak ada aktivitas yang cocok dengan filter. Coba ubah tanggal atau atur ulang filter." : "Belum ada aktivitas yang tercatat hari ini."} />
        ) : (
          <DataTable lebar columns={columns} rows={list.rows} rowKey={(a) => a.id_aktivitas}
            rowClass={(a) => (a.id_koreksi ? "bg-amber-50/40" : "")}
            actions={bolehKoreksi ? (a) => bisa(a) && <Button size="sm" variant="secondary" icon={Undo2} onClick={() => setKoreksi(a)}>Koreksi</Button> : undefined}
            mobileTitle={(a) => <span className="flex items-start justify-between gap-2"><span className="min-w-0">{a.nama_barang}</span><span className={a.id_koreksi ? "text-slate-400 line-through" : ""}><Jumlah a={a} /></span></span>}
            mobileSubtitle={(a) => (
              <span className="mt-1 flex flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2"><JenisChip id={a.jenis_aktivitas} />{ket(a)}<Rute a={a} /></span>
                <span className="text-xs">{waktuLengkap(a.waktu)} · {a.operator}{a.no_dokumen ? ` · ${a.no_dokumen}` : ""}</span>
              </span>)} />
        )}
        <Pagination meta={list.meta} onPage={list.setPage} />
      </Card>

      <ConfirmDialog open={!!koreksi} loading={busy} title="Koreksi aktivitas ini?" confirmText="Ya, koreksi"
        message={koreksi && (
          <span className="block space-y-2">
            <span className="block"><strong>{JENIS_MAP[koreksi.jenis_aktivitas].label}</strong> · {waktuLengkap(koreksi.waktu)} · {koreksi.operator}</span>
            <span className="block">{uraianKoreksi(koreksi)}</span>
            <span className="block text-slate-500">Sistem menambahkan aktivitas penyesuaian yang membalik pengaruhnya. Catatan asal tetap tersimpan sebagai jejak dan tidak dapat dikoreksi dua kali.</span>
          </span>
        )}
        onConfirm={simpanKoreksi} onClose={() => setKoreksi(null)} />
    </>
  );
}
