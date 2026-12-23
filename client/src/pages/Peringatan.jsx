import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, BellOff, CheckCircle2, FileCheck2 } from "lucide-react";
import { api } from "../lib/api";
import { useList } from "../lib/useList";
import { angka, relatif, waktuLengkap } from "../lib/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { usePeringatan } from "../context/PeringatanContext";
import { useSocketEvent } from "../lib/useSocketEvent";
import { JENIS_PER, TINGKAT, TingkatBadge, objek } from "../lib/peringatan";
import { Button, Card, EmptyState, PageHeader, Pagination, Spinner } from "../components/ui";
import { JenisChip, Jumlah, Rute } from "../components/Feed";
import DokumenModal from "../components/DokumenModal";

const STATUS = [{ id: "baru", label: "Perlu tindakan" }, { id: "selesai", label: "Sudah ditangani" }, { id: "", label: "Semua" }];

function Baris({ label, children }) {
  return <div className="flex gap-3 py-1 text-sm"><dt className="w-28 shrink-0 text-slate-500">{label}</dt><dd className="min-w-0 flex-1 text-slate-900">{children}</dd></div>;
}

/** Panel rincian peringatan, riwayat aktivitas terkait, dan catatan penanganan (Gambar 3.11). */
function Rincian({ id, onTutup, onSelesai }) {
  const { user } = useAuth();
  const toast = useToast();
  const [p, setP] = useState(null);
  const [catatan, setCatatan] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setP(null); setCatatan(""); setErr("");
    api.get(`/api/peringatan/${id}`).then((r) => setP(r.data)).catch((e) => { toast.error(e.message); onTutup(); });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const simpan = async (e) => {
    e.preventDefault();
    if (catatan.trim().length < 5) return setErr("Tuliskan hasil penanganan minimal 5 karakter.");
    setBusy(true);
    try {
      const r = await api.patch(`/api/peringatan/${id}`, { catatan });
      toast.success("Peringatan ditandai selesai.");
      setP((x) => ({ ...x, ...r.data }));
      onSelesai();
    } catch (e2) { setErr(e2.fields?.catatan || e2.message); } finally { setBusy(false); }
  };

  if (!p) return <Card><Spinner /></Card>;
  const J = JENIS_PER[p.jenis];
  const selisih = p.akt_jumlah != null && p.akt_jumlah_sistem != null ? p.akt_jumlah - p.akt_jumlah_sistem : null;
  return (
    <Card className="overflow-hidden">
      <div className={`border-l-4 px-5 py-4 ${TINGKAT[p.tingkat].garis}`}>
        <button onClick={onTutup} className="mb-2 inline-flex items-center gap-1 text-sm text-blue-700 lg:hidden"><ArrowLeft className="h-4 w-4" /> Kembali ke daftar</button>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900"><J.icon className="h-5 w-5 text-slate-500" /> {J.label}</h2>
          <TingkatBadge t={p.tingkat} />
          {p.status === "selesai" && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Selesai</span>}
        </div>
        <p className="mt-1 text-sm text-slate-600">{p.pesan}</p>
      </div>
      <div className="space-y-5 border-t border-slate-100 px-5 py-4">
        <dl>
          <Baris label="Muncul">{waktuLengkap(p.dibuat_pada)}{Date.now() - new Date(p.dibuat_pada) < 864e5 && ` (${relatif(p.dibuat_pada)})`}</Baris>
          {p.nama_barang && <Baris label="Barang">{p.nama_barang} <span className="font-mono text-xs text-slate-500">{p.kode_barcode}</span></Baris>}
          {p.jenis === "selisih_opname" && <>
            <Baris label="Lokasi"><span className="font-mono">{p.kode_lokasi}</span></Baris>
            <Baris label="Stok sistem">{angka(p.akt_jumlah_sistem)} {p.satuan}</Baris>
            <Baris label="Hasil hitung">{angka(p.akt_jumlah)} {p.satuan}</Baris>
            <Baris label="Selisih"><span className={`font-semibold ${selisih < 0 ? "text-red-700" : "text-amber-700"}`}>{selisih > 0 ? "+" : ""}{selisih} {p.satuan}</span></Baris>
          </>}
          {p.jenis === "stok_minimum" && <Baris label="Stok minimum">{angka(p.stok_minimum)} {p.satuan}</Baris>}
          {p.no_dokumen && <Baris label="Dokumen"><span className="font-mono">{p.no_dokumen}</span></Baris>}
          {p.jenis !== "selisih_opname" && (
            <Baris label="Stok sekarang">
              {p.stok_sekarang.length ? p.stok_sekarang.map((s) => `${s.kode_lokasi}: ${angka(s.jumlah)}`).join(" · ") : "tidak ada stok di lokasi mana pun"}
            </Baris>
          )}
        </dl>

        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-900">{p.judul_riwayat}</h3>
          {p.riwayat.length === 0 ? <p className="text-sm text-slate-500">Tidak ada aktivitas terkait dalam 7 hari terakhir.</p> : (
            <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
              {p.riwayat.map((a) => (
                <li key={a.id_aktivitas} className={`flex items-center gap-2 px-3 py-2 text-sm ${a.id_aktivitas === p.id_aktivitas ? "bg-amber-50" : ""}`}>
                  <span className="hidden w-24 shrink-0 text-xs tabular-nums text-slate-500 sm:block">{waktuLengkap(a.waktu)}</span>
                  <JenisChip id={a.jenis_aktivitas} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-slate-900">{a.nama_barang}</span>
                    <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500"><Rute a={a} /> · {a.operator}<span className="sm:hidden">· {waktuLengkap(a.waktu)}</span></span>
                  </span>
                  <span className="font-semibold tabular-nums"><Jumlah a={a} /></span>
                </li>
              ))}
            </ul>
          )}
          <Link to={p.jenis === "selisih_opname" ? `/aktivitas?lokasi=${encodeURIComponent(p.kode_lokasi)}&semua=1` : `/aktivitas?q=${encodeURIComponent(p.kode_barcode || "")}&semua=1`}
            className="mt-2 inline-block text-sm font-medium text-blue-700">Telusuri riwayat lengkap di halaman Aktivitas</Link>
        </div>

        {p.status === "selesai" ? (
          <div className="rounded-xl bg-emerald-50 p-4 text-sm">
            <p className="font-medium text-emerald-900">Catatan penanganan</p>
            <p className="mt-1 text-emerald-900">{p.catatan}</p>
            <p className="mt-2 text-xs text-emerald-800">Ditangani {p.penangan} · {waktuLengkap(p.ditangani_pada)}</p>
          </div>
        ) : user.peran === "supervisor" ? (
          <form onSubmit={simpan} noValidate>
            <label htmlFor="catatan" className="block text-sm font-semibold text-slate-900">Catatan penanganan</label>
            <p className="mb-2 text-xs text-slate-500">Tuliskan hasil penelusuran dan tindakan yang dilakukan. Catatan tersimpan sebagai jejak dan tidak dapat diubah.</p>
            <textarea id="catatan" rows={3} maxLength={255} value={catatan} onChange={(e) => { setCatatan(e.target.value); setErr(""); }}
              aria-invalid={!!err} placeholder="Contoh: dihitung ulang bersama operator, 4 karung rusak dipindah ke area retur."
              className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${err ? "border-red-400 focus:ring-red-100" : "border-slate-300 focus:border-blue-600 focus:ring-blue-100"}`} />
            <div className="mt-1 flex items-start justify-between gap-3">
              <p className="text-sm text-red-600" role={err ? "alert" : undefined}>{err}</p>
              <span className="shrink-0 text-xs text-slate-400">{catatan.length}/255</span>
            </div>
            <div className="mt-2 flex justify-end"><Button type="submit" icon={CheckCircle2} loading={busy}>Tandai selesai</Button></div>
          </form>
        ) : (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Peringatan ini sedang ditindaklanjuti oleh supervisor gudang.</p>
        )}
      </div>
    </Card>
  );
}

/** Halaman peringatan dan verifikasi dokumen (Gambar 3.11, KF-11 dan KF-12). */
export default function Peringatan() {
  const { user } = useAuth();
  const { versi, muatUlang } = usePeringatan();
  const [cari, setCari] = useSearchParams();
  const pilih = Number(cari.get("id")) || null;
  const list = useList("/api/peringatan", { status: "baru", jenis: "" });
  const [dok, setDok] = useState({ rows: [], total: 0 });
  const [bukaDok, setBukaDok] = useState(null);
  const p = list.params;

  const muatDok = () => user.peran === "supervisor" && api.get("/api/dokumen", { status: "selesai", limit: 5 }).then((r) => setDok({ rows: r.data, total: r.meta.total })).catch(() => {});
  useEffect(() => { list.reload(); }, [versi]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { muatDok(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useSocketEvent("dokumen:status", muatDok);
  useEffect(() => { // pilih otomatis peringatan pertama di layar lebar
    if (!pilih && list.rows[0] && window.matchMedia("(min-width: 1024px)").matches) setCari({ id: list.rows[0].id_peringatan }, { replace: true });
  }, [list.rows]); // eslint-disable-line react-hooks/exhaustive-deps

  const jenisTersedia = Object.keys(list.aktif || JENIS_PER);
  const setPilih = (id) => setCari(id ? { id } : {});

  return (
    <>
      <PageHeader title={user.peran === "supervisor" ? "Peringatan dan verifikasi" : "Peringatan"}
        description={user.peran === "supervisor"
          ? "Tindak lanjuti peringatan otomatis dan verifikasi dokumen yang sudah selesai dikerjakan."
          : <>Peringatan selisih <em>stock opname</em> untuk manajer. Penanganannya dilakukan oleh supervisor gudang.</>} />
      <div className="grid gap-5 lg:grid-cols-5">
        <div className={`min-w-0 space-y-5 lg:col-span-2 ${pilih ? "hidden lg:block" : ""}`}>
          <Card className="overflow-hidden">
            <div className="space-y-3 border-b border-slate-200 p-3">
              <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                {STATUS.map((s) => (
                  <button key={s.id} onClick={() => list.set({ status: s.id })}
                    className={`flex-1 rounded-md px-2 py-1.5 text-sm font-medium ${p.status === s.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}>{s.label}</button>
                ))}
              </div>
              {jenisTersedia.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {[["", "Semua jenis"], ...jenisTersedia.map((j) => [j, JENIS_PER[j].teks || JENIS_PER[j].label])].map(([id, label]) => (
                    <button key={id} onClick={() => list.set({ jenis: id })}
                      className={`rounded-full px-3 py-2 text-xs font-medium ${p.jenis === id ? "bg-blue-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>
                      {label}{id && list.aktif?.[id] ? ` (${list.aktif[id]})` : ""}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {list.loading && !list.rows.length ? <Spinner /> : list.rows.length === 0 ? (
              <EmptyState icon={p.status === "baru" ? CheckCircle2 : BellOff} title={p.status === "baru" ? "Tidak ada peringatan yang perlu ditindaklanjuti" : "Belum ada peringatan"}
                message={`Aturan yang dipantau: stok di bawah minimum, barang di DOCK-IN lebih dari ${list.aturan?.penempatan_batas_menit ?? 60} menit, dan selisih hasil stock opname.`} />
            ) : (
              <ul className="divide-y divide-slate-100">
                {list.rows.map((x) => {
                  const J = JENIS_PER[x.jenis];
                  return (
                    <li key={x.id_peringatan}>
                      <button onClick={() => setPilih(x.id_peringatan)}
                        className={`block w-full border-l-4 px-4 py-3 text-left ${TINGKAT[x.tingkat].garis} ${pilih === x.id_peringatan ? "bg-blue-50" : "hover:bg-slate-50"}`}>
                        <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                          <J.icon className="h-4 w-4 shrink-0 text-slate-500" /> {J.label}
                          <span className="font-mono text-xs text-slate-500">· {objek(x)}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                          <TingkatBadge t={x.tingkat} /> <span>{x.status === "baru" ? "baru" : `selesai · ${x.penangan}`}</span> <span className="ml-auto">{relatif(x.dibuat_pada)}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <Pagination meta={list.meta} onPage={list.setPage} />
          </Card>

          {user.peran === "supervisor" && (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><FileCheck2 className="h-4 w-4 text-slate-500" /> Dokumen menunggu verifikasi
                  <span className="rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-600">{dok.total}</span></h2>
                <Link to="/dokumen" className="-my-1.5 py-1.5 text-sm font-medium text-blue-700">Semua</Link>
              </div>
              {dok.rows.length === 0 ? <p className="px-4 py-6 text-center text-sm text-slate-500">Tidak ada dokumen yang menunggu verifikasi.</p> : (
                <ul className="divide-y divide-slate-100">
                  {dok.rows.map((d) => (
                    <li key={d.id_dokumen}>
                      <button onClick={() => setBukaDok(d.id_dokumen)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-slate-50">
                        <span className="font-mono font-medium text-slate-900">{d.no_dokumen}</span>
                        <span className="text-slate-500">{d.jenis === "penerimaan" ? "Penerimaan" : "Pengiriman"}</span>
                        <span className="ml-auto text-xs text-slate-500">{d.jumlah_aktivitas} baris</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>

        <div className={`min-w-0 lg:col-span-3 ${pilih ? "" : "hidden lg:block"}`}>
          {pilih ? <Rincian key={pilih} id={pilih} onTutup={() => setPilih(null)} onSelesai={() => { list.reload(); muatUlang(); }} /> : (
            <Card className="flex h-full min-h-60 items-center justify-center p-8 text-center text-sm text-slate-500">Pilih peringatan di sebelah kiri untuk melihat rinciannya.</Card>
          )}
        </div>
      </div>
      <DokumenModal id={bukaDok} onClose={() => setBukaDok(null)} onBerubah={muatDok} />
    </>
  );
}
