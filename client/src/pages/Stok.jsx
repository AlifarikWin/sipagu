import { Fragment, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, ChevronDown, Package } from "lucide-react";
import { useList } from "../lib/useList";
import { useSocketEvent } from "../lib/useSocketEvent";
import { api } from "../lib/api";
import { angka, relatif } from "../lib/format";
import { Badge, Button, Card, EmptyState, PageHeader, Pagination, SearchInput, Select, Spinner } from "../components/ui";

function StatusStok({ b }) {
  if (b.total === 0) return <Badge tone="slate">Kosong</Badge>;
  if (b.total < b.stok_minimum) return <Badge tone="amber"><AlertTriangle className="mr-1 inline h-3 w-3" />Di bawah minimum</Badge>;
  return <Badge tone="green">Aman</Badge>;
}

function Rincian({ b }) {
  if (!b.lokasi.length) return <p className="text-sm text-slate-500">Barang ini belum tersimpan di lokasi mana pun.</p>;
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {b.lokasi.map((l) => (
        <li key={l.kode_lokasi} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200">
          <span>
            <span className="font-mono text-sm font-medium text-slate-900">{l.kode_lokasi}</span>
            <span className="block text-xs text-slate-500">{l.zona === "DOCK" ? "Area dok" : `Zona ${l.zona}`} · {relatif(l.diperbarui_pada)}</span>
          </span>
          <span className="font-semibold tabular-nums">{angka(l.jumlah)} <span className="text-xs font-normal text-slate-500">{b.satuan}</span></span>
        </li>
      ))}
    </ul>
  );
}

/** Posisi stok terkini per barang dan per lokasi, diperbarui otomatis. */
export default function Stok() {
  const [cari] = useSearchParams();
  const list = useList("/api/stok", { zona: cari.get("zona") || "", status: "" });
  const [zona, setZona] = useState([]);
  const [buka, setBuka] = useState(new Set());
  const timer = useRef(null);
  const p = list.params;

  useEffect(() => { api.get("/api/lokasi/zona").then((r) => setZona(r.data)).catch(() => {}); return () => clearTimeout(timer.current); }, []);
  useSocketEvent("stok:berubah", () => { clearTimeout(timer.current); timer.current = setTimeout(list.reload, 500); });
  const toggle = (id) => setBuka((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <>
      <PageHeader title="Stok" description="Jumlah barang di setiap lokasi. Angka diperbarui otomatis setiap kali operator mencatat aktivitas." />
      <Card className="overflow-hidden">
        <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-4">
          <SearchInput value={p.q} onChange={(q) => list.set({ q })} placeholder="Cari kode atau nama barang" className="sm:col-span-2" />
          <Select aria-label="Zona" value={p.zona} onChange={(e) => list.set({ zona: e.target.value })}>
            <option value="">Semua zona</option>
            {zona.map((z) => <option key={z} value={z}>{z === "DOCK" ? "Area dok" : `Zona ${z}`}</option>)}
          </Select>
          <Select aria-label="Status stok" value={p.status} onChange={(e) => list.set({ status: e.target.value })}>
            <option value="">Semua barang</option>
            <option value="ada">Yang ada stoknya</option>
            <option value="kurang">Di bawah stok minimum</option>
          </Select>
        </div>

        {list.loading && !list.rows.length ? <Spinner /> : list.error ? (
          <EmptyState title="Gagal memuat" message={list.error} action={<Button onClick={list.reload}>Coba lagi</Button>} />
        ) : list.rows.length === 0 ? (
          <EmptyState icon={Package} title="Tidak ada barang" message="Tidak ada barang yang cocok dengan pencarian atau filter." />
        ) : (
          <>
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Barang</th>
                  <th className="px-4 py-3 font-semibold">Kategori</th>
                  <th className="px-4 py-3 text-right font-semibold">{p.zona ? "Stok di zona" : "Total stok"}</th>
                  <th className="px-4 py-3 text-right font-semibold">Minimum</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Lokasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.rows.map((b) => (
                  <Fragment key={b.id_barang}>
                    <tr className={b.lokasi.length ? "cursor-pointer hover:bg-slate-50/70" : ""} onClick={() => b.lokasi.length && toggle(b.id_barang)}>
                      <td className="px-4 py-3"><div className="font-medium text-slate-900">{b.nama_barang}</div><div className="font-mono text-xs text-slate-500">{b.kode_barcode}</div></td>
                      <td className="px-4 py-3 text-slate-600">{b.nama_kategori}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{angka(b.total)} <span className="text-xs font-normal text-slate-500">{b.satuan}</span></td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-500">{angka(b.stok_minimum)}</td>
                      <td className="px-4 py-3"><StatusStok b={b} /></td>
                      <td className="px-4 py-3">
                        {b.lokasi.length ? (
                          <button type="button" aria-expanded={buka.has(b.id_barang)} className="inline-flex items-center gap-1 text-sm font-medium text-blue-700">
                            {b.lokasi.length} lokasi <ChevronDown className={`h-4 w-4 transition-transform ${buka.has(b.id_barang) ? "rotate-180" : ""}`} />
                          </button>
                        ) : <span className="text-sm text-slate-400">Belum ada</span>}
                      </td>
                    </tr>
                    {buka.has(b.id_barang) && <tr><td colSpan={6} className="bg-slate-50 px-4 py-3"><Rincian b={b} /></td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-slate-100 md:hidden">
              {list.rows.map((b) => (
                <li key={b.id_barang}>
                  <button type="button" disabled={!b.lokasi.length} onClick={() => toggle(b.id_barang)} aria-expanded={buka.has(b.id_barang)} className="flex w-full items-start gap-3 px-4 py-3 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-900">{b.nama_barang}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500"><span className="font-mono">{b.kode_barcode}</span><StatusStok b={b} /></span>
                    </span>
                    <span className="text-right">
                      <span className="block font-semibold tabular-nums">{angka(b.total)}</span>
                      {b.lokasi.length ? <span className="inline-flex items-center text-xs text-blue-700">{b.lokasi.length} lokasi <ChevronDown className={`h-3.5 w-3.5 ${buka.has(b.id_barang) ? "rotate-180" : ""}`} /></span> : <span className="text-xs text-slate-400">Belum ada</span>}
                    </span>
                  </button>
                  {buka.has(b.id_barang) && <div className="bg-slate-50 px-4 py-3"><Rincian b={b} /></div>}
                </li>
              ))}
            </ul>
          </>
        )}
        <Pagination meta={list.meta} onPage={list.setPage} />
      </Card>
    </>
  );
}
