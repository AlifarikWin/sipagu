import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck } from "lucide-react";
import { api } from "../lib/api";
import { angka, waktuLengkap } from "../lib/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Badge, Button, Modal, Spinner } from "./ui";
import { JenisChip, Jumlah, Rute } from "./Feed";

export const STATUS_DOK = {
  draf: { label: "Draf", tone: "slate" },
  diproses: { label: "Diproses", tone: "blue" },
  selesai: { label: "Selesai, menunggu verifikasi", pendek: "Menunggu verifikasi", tone: "amber" },
  terverifikasi: { label: "Terverifikasi", tone: "green" },
};
export const StatusDok = ({ s, pendek }) => <Badge tone={STATUS_DOK[s].tone}>{pendek ? STATUS_DOK[s].pendek || STATUS_DOK[s].label : STATUS_DOK[s].label}</Badge>;

/** Rincian dokumen beserta aktivitasnya; supervisor dapat memverifikasi dokumen yang sudah selesai (KF-12). */
export default function DokumenModal({ id, onClose, onBerubah }) {
  const { user } = useAuth();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    setD(null);
    api.get(`/api/dokumen/${id}`).then((r) => setD(r.data)).catch((e) => { toast.error(e.message); onClose(); });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const verifikasi = async () => {
    setBusy(true);
    try {
      const r = await api.patch(`/api/dokumen/${id}/verifikasi`);
      toast.success(r.message);
      setD((x) => ({ ...x, ...r.data }));
      onBerubah?.();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const bisaVerifikasi = user.peran === "supervisor" && d?.status === "selesai";
  const koreksi = d?.aktivitas.filter((a) => a.jenis_aktivitas === "penyesuaian").length || 0;
  return (
    <Modal open={!!id} onClose={onClose} size="lg" title={d ? `Dokumen ${d.no_dokumen}` : "Memuat dokumen"}
      description={d && `${d.jenis === "penerimaan" ? "Penerimaan dari" : "Pengiriman ke"} ${d.mitra}`}
      footer={d && <>
        <Link to={`/aktivitas?id_dokumen=${d.id_dokumen}&semua=1`} onClick={onClose} className="mr-auto text-sm font-medium text-blue-700">Buka di halaman Aktivitas</Link>
        <Button variant="secondary" onClick={onClose}>Tutup</Button>
        {bisaVerifikasi && <Button icon={BadgeCheck} loading={busy} onClick={verifikasi}>Verifikasi dokumen</Button>}
      </>}>
      {!d ? <Spinner /> : (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-slate-500">Status</dt><dd className="mt-0.5"><StatusDok s={d.status} pendek /></dd></div>
            <div><dt className="text-xs text-slate-500">Tanggal</dt><dd className="mt-0.5 text-slate-800">{waktuLengkap(d.tanggal)}</dd></div>
            <div><dt className="text-xs text-slate-500">Dibuat oleh</dt><dd className="mt-0.5 text-slate-800">{d.pembuat}</dd></div>
            <div><dt className="text-xs text-slate-500">Diverifikasi oleh</dt><dd className="mt-0.5 text-slate-800">{d.verifikator || "–"}</dd></div>
          </dl>
          {bisaVerifikasi && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Periksa daftar barang di bawah dengan dokumen fisik. Bila ada baris yang salah, koreksi dahulu dari halaman Aktivitas, lalu verifikasi.
            </p>
          )}
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="flex items-center justify-between bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
              <span>{d.aktivitas.length} aktivitas{koreksi ? ` (${koreksi} koreksi)` : ""}</span>
              <span>{angka(d.jumlah_unit)} unit {d.jenis === "penerimaan" ? "diterima" : "dikirim"}</span>
            </div>
            {d.aktivitas.length === 0 ? <p className="px-3 py-6 text-center text-sm text-slate-500">Belum ada barang yang dicatat pada dokumen ini.</p> : (
              <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                {d.aktivitas.map((a) => (
                  <li key={a.id_aktivitas} className={`flex items-center gap-3 px-3 py-2 text-sm ${a.id_koreksi ? "opacity-60" : ""}`}>
                    <JenisChip id={a.jenis_aktivitas} />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate font-medium text-slate-900 ${a.id_koreksi ? "line-through" : ""}`}>{a.nama_barang}</span>
                      <span className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500"><Rute a={a} /> · {a.operator} · {waktuLengkap(a.waktu)}{a.id_koreksi ? " · dikoreksi" : ""}</span>
                    </span>
                    <span className="font-semibold tabular-nums"><Jumlah a={a} /></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
