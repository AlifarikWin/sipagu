import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { useForm } from "../lib/useForm";
import { useToast } from "../context/ToastContext";
import { Button, Card, ConfirmDialog, DataTable, EmptyState, IconButton, Input, Modal, PageHeader, Spinner } from "../components/ui";

export default function Kategori() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const tambah = useForm({ nama_kategori: "" });
  const ubah = useForm({ nama_kategori: "" });
  const [edit, setEdit] = useState(null);
  const [hapus, setHapus] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get("/api/kategori").then((r) => setRows(r.data)).catch((e) => toast.error(e.message)), [toast]);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submitTambah = (e) => {
    e.preventDefault();
    tambah.run(async (v) => { const r = await api.post("/api/kategori", v); toast.success(r.message); tambah.reset(); load(); })
      .catch((x) => !Object.keys(x.fields || {}).length && toast.error(x.message));
  };
  const submitUbah = (e) => {
    e.preventDefault();
    ubah.run(async (v) => { const r = await api.put(`/api/kategori/${edit.id_kategori}`, v); toast.success(r.message); setEdit(null); load(); })
      .catch((x) => !Object.keys(x.fields || {}).length && toast.error(x.message));
  };
  const doHapus = async () => {
    setBusy(true);
    try { const r = await api.del(`/api/kategori/${hapus.id_kategori}`); toast.success(r.message); load(); }
    catch (e) { toast.error(e.message); }
    finally { setBusy(false); setHapus(null); }
  };

  return (
    <>
      <PageHeader title="Kategori" description="Kelompok barang untuk memudahkan pencarian dan laporan." />
      <Card className="mb-4 p-4">
        <form onSubmit={submitTambah} className="flex flex-col gap-3 sm:flex-row sm:items-start" noValidate>
          <div className="flex-1"><Input placeholder="Nama kategori baru, misalnya Minuman" aria-label="Nama kategori baru" {...tambah.bind("nama_kategori")} maxLength={50} /></div>
          <Button type="submit" icon={Plus} loading={tambah.busy}>Tambah kategori</Button>
        </form>
      </Card>
      <Card>
        {!rows ? <Spinner /> : rows.length === 0 ? (
          <EmptyState icon={Tags} title="Belum ada kategori" message="Ketik nama kategori pada kolom di atas lalu tekan Tambah kategori." />
        ) : (
          <DataTable rows={rows} rowKey={(r) => r.id_kategori}
            columns={[
              { key: "nama_kategori", header: "Nama kategori", render: (r) => <span className="font-medium text-slate-900">{r.nama_kategori}</span> },
              { key: "jumlah_barang", header: "Jumlah barang", className: "text-right" },
            ]}
            mobileTitle={(r) => r.nama_kategori} mobileSubtitle={(r) => `${r.jumlah_barang} barang`}
            actions={(r) => <>
              <IconButton icon={Pencil} label={`Ubah ${r.nama_kategori}`} onClick={() => { ubah.reset({ nama_kategori: r.nama_kategori }); setEdit(r); }} />
              <IconButton icon={Trash2} tone="red" label={r.jumlah_barang > 0 ? "Masih dipakai barang" : `Hapus ${r.nama_kategori}`}
                disabled={r.jumlah_barang > 0} onClick={() => setHapus(r)} />
            </>} />
        )}
      </Card>
      {rows?.some((r) => r.jumlah_barang > 0) && <p className="mt-3 text-xs text-slate-500">Kategori yang masih dipakai barang tidak dapat dihapus.</p>}

      <Modal open={!!edit} title="Ubah kategori" onClose={() => setEdit(null)} size="sm"
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Batal</Button><Button type="submit" form="form-kat" loading={ubah.busy}>Simpan</Button></>}>
        <form id="form-kat" onSubmit={submitUbah} noValidate><Input label="Nama kategori" required {...ubah.bind("nama_kategori")} maxLength={50} /></form>
      </Modal>
      <ConfirmDialog open={!!hapus} danger loading={busy} title="Hapus kategori?" confirmText="Hapus"
        message={hapus && <>Kategori <strong>{hapus.nama_kategori}</strong> akan dihapus.</>} onConfirm={doHapus} onClose={() => setHapus(null)} />
    </>
  );
}
