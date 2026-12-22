import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, MapPin, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { angka } from "../lib/format";
import { useList } from "../lib/useList";
import { useForm } from "../lib/useForm";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Badge, Button, Card, ConfirmDialog, DataTable, EmptyState, IconButton, Input, Modal, PageHeader, Pagination, SearchInput, Spinner } from "../components/ui";

const kosong = { kode_lokasi: "", zona: "", rak: "", kapasitas: "100" };

function FormLokasi({ open, data, zonaList, onClose, onSaved }) {
  const toast = useToast();
  const f = useForm(kosong);
  const edit = !!data?.id_lokasi;
  useEffect(() => { if (open) f.reset(edit ? { ...data, kapasitas: String(data.kapasitas) } : kosong); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (e) => {
    e.preventDefault();
    f.run(async (v) => {
      const r = edit ? await api.put(`/api/lokasi/${data.id_lokasi}`, v) : await api.post("/api/lokasi", v);
      toast.success(r.message); onSaved();
    }).catch((x) => !Object.keys(x.fields || {}).length && toast.error(x.message));
  };
  return (
    <Modal open={open} onClose={onClose} title={edit ? "Ubah lokasi" : "Tambah lokasi"} description="Setiap rak memiliki kode yang dicetak sebagai label barcode."
      footer={<><Button variant="secondary" onClick={onClose} disabled={f.busy}>Batal</Button><Button type="submit" form="form-lokasi" loading={f.busy}>Simpan</Button></>}>
      <form id="form-lokasi" onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Kode lokasi" required {...f.bind("kode_lokasi")} disabled={data?.khusus} className="font-mono uppercase" maxLength={20}
          placeholder="A-04-1" hint={data?.khusus ? "Kode lokasi sistem tidak dapat diubah." : "Format yang disarankan: zona-nomor rak-tingkat, misalnya A-04-1."} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Zona" required list="zona-list" {...f.bind("zona")} maxLength={20} placeholder="A" />
          <datalist id="zona-list">{zonaList.map((z) => <option key={z} value={z} />)}</datalist>
          <Input label="Kapasitas" required type="number" min="0" inputMode="numeric" {...f.bind("kapasitas")} hint="Dalam satuan barang." />
        </div>
        <Input label="Keterangan rak" required {...f.bind("rak")} maxLength={20} placeholder="Rak 04 tingkat 1" />
      </form>
    </Modal>
  );
}

export default function Lokasi() {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const sv = user.peran === "supervisor";
  const list = useList("/api/lokasi", { zona: "", limit: 50 });
  const [zona, setZona] = useState([]);
  const [form, setForm] = useState({ open: false, data: null });
  const [hapus, setHapus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(new Set());
  const [selData, setSelData] = useState({});
  const loadZona = () => api.get("/api/lokasi/zona").then((r) => setZona(r.data)).catch(() => {});
  useEffect(() => { loadZona(); }, []);
  useEffect(() => { setSelData((d) => ({ ...d, ...Object.fromEntries(list.rows.map((r) => [r.id_lokasi, r])) })); }, [list.rows]);

  const doHapus = async () => {
    setBusy(true);
    try { const r = await api.del(`/api/lokasi/${hapus.id_lokasi}`); toast.success(r.message); list.reload(); loadZona(); }
    catch (e) { toast.error(e.message); }
    finally { setBusy(false); setHapus(null); }
  };
  const cetak = () => nav("/cetak-label", { state: { jenis: "lokasi", items: [...sel].map((id) => selData[id]).filter(Boolean).map((l) => ({ kode: l.kode_lokasi, nama: `Zona ${l.zona} · ${l.rak}` })) } });

  return (
    <>
      <PageHeader title="Lokasi" description="Rak penyimpanan serta area penerimaan (DOCK-IN) dan pengiriman (DOCK-OUT)."
        actions={sv && <>
          {sel.size > 0 && <Button variant="secondary" icon={Printer} onClick={cetak}>Cetak label ({sel.size})</Button>}
          <Button icon={Plus} onClick={() => setForm({ open: true, data: null })}>Tambah lokasi</Button>
        </>} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row">
          <SearchInput value={list.params.q} onChange={(q) => list.set({ q })} placeholder="Cari kode lokasi atau rak" className="sm:max-w-sm sm:flex-1" />
          <select value={list.params.zona} onChange={(e) => list.set({ zona: e.target.value })} aria-label="Saring zona" className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-48">
            <option value="">Semua zona</option>
            {zona.map((z) => <option key={z} value={z}>{z === "DOCK" ? "Area dok" : `Zona ${z}`}</option>)}
          </select>
        </div>
        {list.loading && !list.rows.length ? <Spinner /> : list.error ? (
          <EmptyState title="Gagal memuat data" message={list.error} action={<Button variant="secondary" onClick={list.reload}>Coba lagi</Button>} />
        ) : list.rows.length === 0 ? (
          <EmptyState icon={MapPin} title="Lokasi tidak ditemukan" message="Coba kata kunci atau zona lain." />
        ) : (
          <DataTable rows={list.rows} rowKey={(r) => r.id_lokasi} selectable={sv} selected={sel} onSelect={setSel}
            columns={[
              { key: "kode_lokasi", header: "Kode", render: (r) => <span className="font-mono text-xs font-semibold text-slate-700">{r.kode_lokasi}</span> },
              { key: "zona", header: "Zona", render: (r) => r.khusus ? <Badge tone="violet">Area dok</Badge> : `Zona ${r.zona}` },
              { key: "rak", header: "Keterangan" },
              { key: "kapasitas", header: "Kapasitas", className: "text-right", render: (r) => r.khusus ? "–" : angka(r.kapasitas) },
              { key: "terisi", header: "Terisi", className: "text-right", render: (r) => angka(r.terisi) },
            ]}
            mobileTitle={(r) => <span className="font-mono">{r.kode_lokasi}</span>}
            mobileSubtitle={(r) => `${r.khusus ? "Area dok" : "Zona " + r.zona} · ${r.rak}`}
            actions={sv ? (r) => <>
              <IconButton icon={Pencil} label={`Ubah ${r.kode_lokasi}`} onClick={() => setForm({ open: true, data: r })} />
              {r.khusus
                ? <span className="inline-flex h-9 w-9 items-center justify-center text-slate-300" title="Lokasi sistem tidak dapat dihapus"><Lock className="h-4 w-4" /></span>
                : <IconButton icon={Trash2} tone="red" label={`Hapus ${r.kode_lokasi}`} onClick={() => setHapus(r)} />}
            </> : undefined} />
        )}
        <Pagination meta={list.meta} onPage={list.setPage} />
      </Card>
      <FormLokasi open={form.open} data={form.data} zonaList={zona.filter((z) => z !== "DOCK")} onClose={() => setForm({ open: false, data: null })}
        onSaved={() => { setForm({ open: false, data: null }); list.reload(); loadZona(); }} />
      <ConfirmDialog open={!!hapus} danger loading={busy} title="Hapus lokasi?" confirmText="Hapus"
        message={hapus && <>Lokasi <strong>{hapus.kode_lokasi}</strong> akan dihapus. Lokasi yang masih menyimpan barang atau memiliki riwayat aktivitas tidak dapat dihapus.</>}
        onConfirm={doHapus} onClose={() => setHapus(null)} />
    </>
  );
}
