import { History } from "lucide-react";
import { useList } from "../lib/useList";
import { useSocketEvent } from "../lib/useSocketEvent";
import { waktuLengkap } from "../lib/format";
import { Jumlah } from "../components/Feed";
import { JENIS, JENIS_MAP, JenisLabel } from "../lib/jenis";
import { EmptyState, Pagination, Spinner } from "../components/ui";

/** Riwayat aktivitas milik operator yang sedang masuk. */
export default function Riwayat() {
  const list = useList("/api/aktivitas", { jenis: "" });
  useSocketEvent("aktivitas:baru", () => list.params.page === 1 && list.reload());
  return (
    <>
      <h1 className="text-xl font-semibold text-slate-900">Riwayat saya</h1>
      <p className="mt-1 text-sm text-slate-500">Aktivitas yang pernah Anda catat.</p>
      <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {[{ id: "", pendek: "Semua" }, ...JENIS].map((j) => (
          <button key={j.id} onClick={() => list.set({ jenis: j.id })}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium ${list.params.jenis === j.id ? "bg-blue-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>
            {j.pendek}
          </button>
        ))}
      </div>
      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {list.loading && !list.rows.length ? <Spinner /> : list.rows.length === 0 ? (
          <EmptyState icon={History} title="Belum ada aktivitas" message="Aktivitas yang Anda kirim akan tampil di sini." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.rows.map((a) => {
              const J = JENIS_MAP[a.jenis_aktivitas];
              return (
                <li key={a.id_aktivitas} className="flex gap-3 px-4 py-3">
                  <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600"><J.icon className="h-4 w-4" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-medium text-slate-900">{a.nama_barang}</span>
                      <span className="shrink-0 text-sm font-semibold text-slate-900"><Jumlah a={a} /></span>
                    </div>
                    <div className="text-xs text-slate-500">
                      <JenisLabel id={a.jenis_aktivitas} /> · {[a.lokasi_asal, a.lokasi_tujuan].filter(Boolean).join(" → ")} · {waktuLengkap(a.waktu)}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination meta={list.meta} onPage={list.setPage} />
      </div>
    </>
  );
}
