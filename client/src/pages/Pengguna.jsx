import { useEffect, useState } from "react";
import { Copy, KeyRound, Pencil, Plus, RefreshCw, Users } from "lucide-react";
import { api } from "../lib/api";
import { tanggal, PERAN_LABEL } from "../lib/format";
import { useList } from "../lib/useList";
import { useForm } from "../lib/useForm";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Badge, Button, Card, DataTable, EmptyState, IconButton, Input, Modal, PageHeader, Pagination, SearchInput, Spinner } from "../components/ui";

const PERAN = [
  { id: "operator", desc: "Mencatat aktivitas gudang melalui ponsel." },
  { id: "supervisor", desc: "Memantau, memverifikasi, dan mengelola data master serta pengguna." },
  { id: "manajer", desc: "Melihat indikator kinerja dan mengunduh laporan." },
];
const PERAN_TONE = { supervisor: "blue", manajer: "violet", operator: "slate" };

function buatSandi() {
  const huruf = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz", angka = "23456789";
  const pick = (s) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  return Array.from({ length: 6 }, () => pick(huruf)).join("") + pick(angka) + pick(angka);
}

function PeranPicker({ value, onChange, error, disabled }) {
  return (
    <fieldset>
      <legend className="mb-1.5 block text-sm font-medium text-slate-700">Peran <span className="text-red-600">*</span></legend>
      <div className="space-y-2">
        {PERAN.map((p) => (
          <label key={p.id} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${value === p.id ? "border-blue-600 bg-blue-50/60" : "border-slate-200 hover:bg-slate-50"} ${disabled ? "cursor-not-allowed opacity-60" : ""}`}>
            <input type="radio" name="peran" value={p.id} checked={value === p.id} onChange={onChange} disabled={disabled} className="mt-1" />
            <span><span className="block text-sm font-medium text-slate-900">{PERAN_LABEL[p.id]}</span><span className="block text-xs text-slate-500">{p.desc}</span></span>
          </label>
        ))}
      </div>
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </fieldset>
  );
}

function SandiField({ f }) {
  const toast = useToast();
  return (
    <div>
      <div className="flex gap-2">
        <div className="flex-1"><Input label="Kata sandi awal" required {...f.bind("password")} hint="Minimal 8 karakter. Sampaikan kepada pengguna dan minta diganti setelah masuk." className="font-mono" /></div>
        <div className="flex gap-1 pt-[26px]">
          <IconButton icon={RefreshCw} label="Buat kata sandi otomatis" onClick={() => f.setValues((v) => ({ ...v, password: buatSandi() }))} />
          <IconButton icon={Copy} label="Salin kata sandi" onClick={() => navigator.clipboard?.writeText(f.values.password).then(() => toast.info("Kata sandi disalin."))} />
        </div>
      </div>
    </div>
  );
}

export default function Pengguna() {
  const { user } = useAuth();
  const toast = useToast();
  const list = useList("/api/pengguna", { peran: "" });
  const [mode, setMode] = useState(null); // {tipe: 'tambah'|'ubah'|'sandi', data}
  const f = useForm({});

  useEffect(() => {
    if (!mode) return;
    if (mode.tipe === "tambah") f.reset({ nama: "", username: "", peran: "operator", password: buatSandi() });
    if (mode.tipe === "ubah") f.reset({ nama: mode.data.nama, peran: mode.data.peran, status_aktif: mode.data.status_aktif });
    if (mode.tipe === "sandi") f.reset({ password: buatSandi() });
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e) => {
    e.preventDefault();
    f.run(async (v) => {
      let r;
      if (mode.tipe === "tambah") r = await api.post("/api/pengguna", v);
      if (mode.tipe === "ubah") r = await api.put(`/api/pengguna/${mode.data.id_pengguna}`, v);
      if (mode.tipe === "sandi") r = await api.put(`/api/pengguna/${mode.data.id_pengguna}/password`, v);
      toast.success(r.message);
      setMode(null); list.reload();
    }).catch((x) => !Object.keys(x.fields || {}).length && toast.error(x.message));
  };
  const diriSendiri = mode?.data?.id_pengguna === user.id;
  const judul = { tambah: "Tambah pengguna", ubah: "Ubah pengguna", sandi: "Atur ulang kata sandi" }[mode?.tipe];

  return (
    <>
      <PageHeader title="Pengguna" description="Akun yang dapat masuk ke SIPAGU beserta perannya."
        actions={<Button icon={Plus} onClick={() => setMode({ tipe: "tambah" })}>Tambah pengguna</Button>} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row">
          <SearchInput value={list.params.q} onChange={(q) => list.set({ q })} placeholder="Cari nama atau nama pengguna" className="sm:max-w-sm sm:flex-1" />
          <select value={list.params.peran} onChange={(e) => list.set({ peran: e.target.value })} aria-label="Saring peran" className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-56">
            <option value="">Semua peran</option>
            {PERAN.map((p) => <option key={p.id} value={p.id}>{PERAN_LABEL[p.id]}</option>)}
          </select>
        </div>
        {list.loading && !list.rows.length ? <Spinner /> : list.rows.length === 0 ? (
          <EmptyState icon={Users} title="Pengguna tidak ditemukan" />
        ) : (
          <DataTable rows={list.rows} rowKey={(r) => r.id_pengguna}
            columns={[
              { key: "nama", header: "Nama", render: (r) => <span className="font-medium text-slate-900">{r.nama}{r.id_pengguna === user.id && <span className="ml-1.5 text-xs font-normal text-slate-500">(Anda)</span>}</span> },
              { key: "username", header: "Nama pengguna", render: (r) => <span className="font-mono text-xs">{r.username}</span> },
              { key: "peran", header: "Peran", render: (r) => <Badge tone={PERAN_TONE[r.peran]}>{PERAN_LABEL[r.peran]}</Badge> },
              { key: "status", header: "Status", render: (r) => r.status_aktif ? <Badge tone="green">Aktif</Badge> : <Badge tone="red">Nonaktif</Badge> },
              { key: "dibuat", header: "Dibuat", render: (r) => tanggal(r.dibuat_pada) },
            ]}
            mobileTitle={(r) => <>{r.nama} {!r.status_aktif && <Badge tone="red">Nonaktif</Badge>}</>}
            mobileSubtitle={(r) => `${r.username} · ${PERAN_LABEL[r.peran]}`}
            actions={(r) => <>
              <IconButton icon={Pencil} label={`Ubah ${r.nama}`} onClick={() => setMode({ tipe: "ubah", data: r })} />
              <IconButton icon={KeyRound} label={`Atur ulang kata sandi ${r.nama}`} onClick={() => setMode({ tipe: "sandi", data: r })} />
            </>} />
        )}
        <Pagination meta={list.meta} onPage={list.setPage} />
      </Card>

      <Modal open={!!mode} onClose={() => setMode(null)} title={judul} description={mode?.data?.nama}
        footer={<><Button variant="secondary" onClick={() => setMode(null)} disabled={f.busy}>Batal</Button><Button type="submit" form="form-pengguna" loading={f.busy}>Simpan</Button></>}>
        <form id="form-pengguna" onSubmit={submit} className="space-y-4" noValidate>
          {mode?.tipe !== "sandi" && <Input label="Nama lengkap" required {...f.bind("nama")} maxLength={100} />}
          {mode?.tipe === "tambah" && <Input label="Nama pengguna" required {...f.bind("username")} autoCapitalize="none" maxLength={50}
            hint="Dipakai untuk masuk. Huruf kecil, angka, titik, atau garis bawah, misalnya operator4." />}
          {mode?.tipe !== "sandi" && <PeranPicker value={f.values.peran} onChange={f.bind("peran").onChange} error={f.errors.peran} disabled={diriSendiri} />}
          {mode?.tipe === "ubah" && (
            <label className={`flex items-start gap-3 rounded-lg border border-slate-200 p-3 ${diriSendiri ? "opacity-60" : ""}`}>
              <input type="checkbox" checked={!!f.values.status_aktif} disabled={diriSendiri}
                onChange={(e) => f.setValues((v) => ({ ...v, status_aktif: e.target.checked }))} className="mt-1 h-4 w-4" />
              <span><span className="block text-sm font-medium text-slate-900">Akun aktif</span>
                <span className="block text-xs text-slate-500">Pengguna nonaktif tidak dapat masuk, dan sesinya yang sedang berjalan langsung berakhir.</span></span>
            </label>
          )}
          {diriSendiri && <p className="text-xs text-slate-500">Anda tidak dapat mengubah peran atau menonaktifkan akun sendiri.</p>}
          {(mode?.tipe === "tambah" || mode?.tipe === "sandi") && <SandiField f={f} />}
        </form>
      </Modal>
    </>
  );
}
