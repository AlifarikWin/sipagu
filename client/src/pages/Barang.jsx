import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Boxes, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { angka } from "../lib/format";
import { useList } from "../lib/useList";
import { useForm } from "../lib/useForm";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Badge, Button, Card, ConfirmDialog, DataTable, EmptyState, IconButton, Input, Modal, PageHeader, Pagination, SearchInput, Select, Spinner } from "../components/ui";

const SATUAN = ["karton", "pak", "unit", "karung", "botol", "dus", "lusin"];
const kosong = { kode_barcode: "", nama_barang: "", id_kategori: "", satuan: "karton", stok_minimum: "0" };

function FormBarang({ open, data, kategori, onClose, onSaved }) {
  const toast = useToast();
  const f = useForm(kosong);
  const edit = !!data?.id_barang;
  useEffect(() => {
    if (!open) return;
    if (edit) f.reset({ ...data, id_kategori: String(data.id_kategori), stok_minimum: String(data.stok_minimum) });
    else {
      f.reset(kosong);
      api.get("/api/barang/kode-berikutnya").then((r) => f.setValues((v) => ({ ...v, kode_barcode: v.kode_barcode || r.kode }))).catch(() => {});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e) => {
    e.preventDefault();
    f.run(async (v) => {
      const r = edit ? await api.put(`/api/barang/${data.id_barang}`, v) : await api.post("/api/barang", v);
      toast.success(r.message);
      onSaved();
    }).catch((x) => !Object.keys(x.fields || {}).length && toast.error(x.message));
  };

  return (
    <Modal open={open} onClose={onClose} title={edit ? "Ubah barang" : "Tambah barang"}
      description={edit ? data.nama_barang : "Kode barang akan dicetak sebagai label barcode."}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={f.busy}>Batal</Button>
        <Button type="submit" form="form-barang" loading={f.busy}>{edit ? "Simpan perubahan" : "Simpan barang"}</Button>
      </>}>
      <form id="form-barang" onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Kode barang" required {...f.bind("kode_barcode")} className="font-mono uppercase" maxLength={50}
          hint="Terisi otomatis. Boleh diganti dengan kode dari pemasok (huruf, angka, tanda hubung)." />
        <Input label="Nama barang" required {...f.bind("nama_barang")} maxLength={100} placeholder="Contoh: Minyak Goreng 1 L" />
        <Select label="Kategori" required {...f.bind("id_kategori")}
          hint={kategori.length === 0 ? <>Belum ada kategori. <Link to="/kategori" className="text-blue-700 underline">Buat kategori</Link> terlebih dahulu.</> : undefined}>
          <option value="">Pilih kategori…</option>
          {kategori.map((k) => <option key={k.id_kategori} value={k.id_kategori}>{k.nama_kategori}</option>)}
        </Select>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Satuan" required list="satuan-list" {...f.bind("satuan")} maxLength={20} />
          <datalist id="satuan-list">{SATUAN.map((s) => <option key={s} value={s} />)}</datalist>
          <Input label="Stok minimum" required type="number" min="0" inputMode="numeric" {...f.bind("stok_minimum")}
            hint="Peringatan muncul bila stok di bawah angka ini." />
        </div>
      </form>
    </Modal>
  );
}

export default function Barang() {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const sv = user.peran === "supervisor";
  const list = useList("/api/barang", { kategori: "" });
  const [kategori, setKategori] = useState([]);
  const [form, setForm] = useState({ open: false, data: null });
  const [hapus, setHapus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(new Set());
  const [selData, setSelData] = useState({});

  useEffect(() => { api.get("/api/kategori").then((r) => setKategori(r.data)).catch(() => {}); }, []);
  useEffect(() => { setSelData((d) => ({ ...d, ...Object.fromEntries(list.rows.map((r) => [r.id_barang, r])) })); }, [list.rows]);

  const doHapus = async () => {
    setBusy(true);
    try { const r = await api.del(`/api/barang/${hapus.id_barang}`); toast.success(r.message); setHapus(null); list.reload(); }
    catch (e) { toast.error(e.message); setHapus(null); }
    finally { setBusy(false); }
  };

  const cetak = () => {
    const items = [...sel].map((id) => selData[id]).filter(Boolean).map((b) => ({ kode: b.kode_barcode, nama: b.nama_barang }));
    nav("/cetak-label", { state: { jenis: "barang", items } });
  };

  const filtered = list.params.q || list.params.kategori;

  return (
    <>
      <PageHeader title="Barang" description="Daftar barang yang disimpan di gudang beserta kode barcode-nya."
        actions={sv && <>
          {sel.size > 0 && <Button variant="secondary" icon={Printer} onClick={cetak}>Cetak label ({sel.size})</Button>}
          <Button icon={Plus} onClick={() => setForm({ open: true, data: null })}>Tambah barang</Button>
        </>} />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row">
          <SearchInput value={list.params.q} onChange={(q) => list.set({ q })} placeholder="Cari kode atau nama barang" className="sm:max-w-sm sm:flex-1" />
          <select value={list.params.kategori} onChange={(e) => list.set({ kategori: e.target.value })} aria-label="Saring kategori"
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-56">
            <option value="">Semua kategori</option>
            {kategori.map((k) => <option key={k.id_kategori} value={k.id_kategori}>{k.nama_kategori}</option>)}
          </select>
          {sv && sel.size > 0 && (
            <button onClick={() => setSel(new Set())} className="text-sm text-slate-500 underline-offset-2 hover:underline sm:ml-auto">Batalkan pilihan</button>
          )}
        </div>

        {list.loading && !list.rows.length ? <Spinner /> : list.error ? (
          <EmptyState title="Gagal memuat data" message={list.error} action={<Button variant="secondary" onClick={list.reload}>Coba lagi</Button>} />
        ) : list.rows.length === 0 ? (
          filtered
            ? <EmptyState title="Barang tidak ditemukan" message="Coba kata kunci atau kategori lain." />
            : <EmptyState icon={Boxes} title="Belum ada barang" message="Tambahkan barang pertama agar operator dapat mulai mencatat aktivitas."
                action={sv && <Button icon={Plus} onClick={() => setForm({ open: true, data: null })}>Tambah barang</Button>} />
        ) : (
          <DataTable rows={list.rows} rowKey={(r) => r.id_barang}
            selectable={sv} selected={sel} onSelect={setSel}
            columns={[
              { key: "kode_barcode", header: "Kode", render: (r) => <span className="font-mono text-xs text-slate-600">{r.kode_barcode}</span> },
              { key: "nama_barang", header: "Nama barang", render: (r) => <span className="font-medium text-slate-900">{r.nama_barang}</span> },
              { key: "kategori", header: "Kategori", render: (r) => <Badge>{r.nama_kategori}</Badge> },
              { key: "satuan", header: "Satuan" },
              { key: "stok_minimum", header: "Stok min.", className: "text-right", render: (r) => angka(r.stok_minimum) },
              { key: "total_stok", header: "Stok", className: "text-right", render: (r) => (
                <span className={r.total_stok < r.stok_minimum ? "font-semibold text-amber-700" : ""} title={r.total_stok < r.stok_minimum ? "Di bawah stok minimum" : undefined}>{angka(r.total_stok)}</span>
              ) },
            ]}
            mobileTitle={(r) => r.nama_barang}
            mobileSubtitle={(r) => <><span className="font-mono">{r.kode_barcode}</span> · {r.nama_kategori} · stok {angka(r.total_stok)} {r.satuan}</>}
            actions={sv ? (r) => <>
              <IconButton icon={Pencil} label={`Ubah ${r.nama_barang}`} onClick={() => setForm({ open: true, data: r })} />
              <IconButton icon={Trash2} tone="red" label={`Hapus ${r.nama_barang}`} onClick={() => setHapus(r)} />
            </> : undefined} />
        )}
        <Pagination meta={list.meta} onPage={list.setPage} />
      </Card>

      {sv && <p className="mt-3 text-xs text-slate-500">Tip: centang beberapa barang lalu tekan <strong>Cetak label</strong> untuk mencetak label barcode.</p>}

      <FormBarang open={form.open} data={form.data} kategori={kategori} onClose={() => setForm({ open: false, data: null })}
        onSaved={() => { setForm({ open: false, data: null }); list.reload(); }} />
      <ConfirmDialog open={!!hapus} danger loading={busy} title="Hapus barang?" confirmText="Hapus"
        message={hapus && <>Barang <strong>{hapus.nama_barang}</strong> ({hapus.kode_barcode}) akan dihapus permanen. Barang yang sudah memiliki riwayat aktivitas atau stok tidak dapat dihapus.</>}
        onConfirm={doHapus} onClose={() => setHapus(null)} />
    </>
  );
}
