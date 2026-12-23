import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, FileText, Loader2, Minus, Plus, RotateCcw, ScanLine, Send, X } from "lucide-react";
import { api } from "../lib/api";
import { angka, jam } from "../lib/format";
import { JENIS_MAP, SLOT_LABEL, DOK_LABEL } from "../lib/jenis";
import { useToast } from "../context/ToastContext";
import Scanner, { umpanBalik } from "../components/Scanner";
import { Button, ConfirmDialog, Input, Spinner } from "../components/ui";
import NotFound from "./NotFound";

const simpanKey = (jenis) => `sipagu:dokumen:${jenis}`;

/* ---------- Pemilihan dokumen (penerimaan / pengiriman) ---------- */
function PilihDokumen({ jenisDok, onPilih }) {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [baru, setBaru] = useState(false);
  const [form, setForm] = useState({ no_dokumen: "", mitra: "" });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const lbl = DOK_LABEL[jenisDok];

  useEffect(() => {
    api.get("/api/dokumen", { jenis: jenisDok, status: "terbuka", limit: 50 }).then((r) => { setList(r.data); if (!r.data.length) setBaru(true); })
      .catch((e) => { toast.error(e.message); setList([]); });
  }, [jenisDok]); // eslint-disable-line react-hooks/exhaustive-deps

  const buat = async (e) => {
    e.preventDefault();
    setBusy(true); setErr({});
    try {
      const r = await api.post("/api/dokumen", { jenis: jenisDok, ...form });
      toast.success(`Dokumen ${r.data.no_dokumen} dibuat.`);
      onPilih(r.data);
    } catch (x) { setErr(x.fields || {}); if (!x.fields) toast.error(x.message); }
    finally { setBusy(false); }
  };

  if (!list) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 text-sm text-blue-900">
        <p className="font-medium">Langkah 1 dari 2: pilih dokumen {jenisDok}</p>
        <p className="mt-0.5 text-blue-800">Setiap barang yang dipindai akan dicatat pada dokumen ini.</p>
      </div>
      {list.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Dokumen yang sedang dikerjakan</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {list.map((d) => (
              <li key={d.id_dokumen}>
                <button onClick={() => onPilih(d)} className="flex h-full w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-sm hover:border-blue-300">
                  <FileText className="h-5 w-5 shrink-0 text-slate-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-sm font-semibold text-slate-900">{d.no_dokumen}</span>
                    <span className="block text-sm text-slate-500">{d.mitra} · {d.jumlah_aktivitas} barang tercatat</span>
                  </span>
                  <ArrowRight className="h-5 w-5 text-slate-300" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {baru ? (
        <form onSubmit={buat} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" noValidate>
          <h2 className="text-sm font-semibold text-slate-700">Dokumen baru</h2>
          <Input label={lbl.no} required value={form.no_dokumen} error={err.no_dokumen} autoCapitalize="characters"
            onChange={(e) => setForm({ ...form, no_dokumen: e.target.value })} className="font-mono uppercase" placeholder={jenisDok === "penerimaan" ? "SJ-2026-0001" : "SO-2026-0001"} />
          <Input label={lbl.mitra} required value={form.mitra} error={err.mitra} onChange={(e) => setForm({ ...form, mitra: e.target.value })} />
          <div className="flex gap-2">
            {list.length > 0 && <Button type="button" variant="secondary" onClick={() => setBaru(false)}>Batal</Button>}
            <Button type="submit" loading={busy} className="flex-1">Mulai mencatat</Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" icon={Plus} className="w-full" onClick={() => setBaru(true)}>Buat dokumen baru</Button>
      )}
    </div>
  );
}

/* ---------- Slot hasil pindai ---------- */
function Slot({ label, nilai, aktif, onUlang }) {
  return (
    <button type="button" onClick={onUlang} disabled={!nilai}
      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${aktif ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100" : nilai ? "border-slate-200 bg-white" : "border-dashed border-slate-300 bg-slate-50"}`}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${nilai ? "bg-emerald-50 text-emerald-600" : "bg-white text-slate-400"}`}>
        {nilai ? <CheckCircle2 className="h-5 w-5" /> : <ScanLine className="h-5 w-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium uppercase tracking-wide text-slate-500">{label}</span>
        {nilai
          ? <><span className="block truncate font-semibold text-slate-900">{nilai.judul}</span><span className="block font-mono text-xs text-slate-500">{nilai.kode}</span></>
          : <span className="block text-sm text-slate-500">{aktif ? "Arahkan kamera ke label…" : "Menunggu pemindaian"}</span>}
      </span>
      {nilai && <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700"><RotateCcw className="h-3.5 w-3.5" />Ganti</span>}
    </button>
  );
}

function Tetap({ label, kode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="ml-auto rounded-md bg-white px-2 py-0.5 font-mono font-semibold text-slate-700 ring-1 ring-slate-200">{kode}</span>
    </div>
  );
}

/* ---------- Halaman pencatatan ---------- */
export default function Aktivitas() {
  const { jenis } = useParams();
  const j = JENIS_MAP[jenis];
  const toast = useToast();
  const [dokumen, setDokumen] = useState(() => { try { return JSON.parse(sessionStorage.getItem(simpanKey(jenis))); } catch { return null; } });
  const [nilai, setNilai] = useState({});
  const [ulang, setUlang] = useState(null);
  const [jumlah, setJumlah] = useState("");
  const [tersedia, setTersedia] = useState(null);
  const [kirim, setKirim] = useState(false);
  const [hasil, setHasil] = useState(null);
  const [cari, setCari] = useState(false);
  const [err, setErr] = useState("");
  const [tutupDok, setTutupDok] = useState(false);
  const [busyTutup, setBusyTutup] = useState(false);

  const slots = j?.slots || [];
  const aktifSlot = ulang || slots.find((s) => !nilai[s]) || null;
  const lokasiAsal = nilai.asal?.kode || j?.tetap?.asal;

  useEffect(() => { if (dokumen) sessionStorage.setItem(simpanKey(jenis), JSON.stringify(dokumen)); else sessionStorage.removeItem(simpanKey(jenis)); }, [dokumen, jenis]);

  // stok tersedia di lokasi asal untuk barang terpilih
  useEffect(() => {
    setTersedia(null);
    if (!nilai.barang || !lokasiAsal) return;
    api.get("/api/stok/cek", { kode_barang: nilai.barang.kode, kode_lokasi: lokasiAsal }).then((r) => setTersedia(r.jumlah)).catch(() => {});
  }, [nilai.barang, lokasiAsal]);

  const onScan = async (kode) => {
    if (!aktifSlot || cari) return;
    setErr(""); setCari(true);
    try {
      if (aktifSlot === "barang") {
        const r = await api.get(`/api/barang/kode/${encodeURIComponent(kode)}`);
        setNilai((v) => ({ ...v, barang: { kode: r.data.kode_barcode, judul: r.data.nama_barang, satuan: r.data.satuan } }));
      } else {
        const r = await api.get(`/api/lokasi/kode/${encodeURIComponent(kode)}`);
        if (r.data.khusus) throw new Error(`${r.data.kode_lokasi} bukan rak penyimpanan. Pindai label rak.`);
        const lain = aktifSlot === "asal" ? nilai.tujuan : aktifSlot === "tujuan" ? nilai.asal : null;
        if (lain?.kode === r.data.kode_lokasi) throw new Error("Rak asal dan rak tujuan tidak boleh sama.");
        setNilai((v) => ({ ...v, [aktifSlot]: { kode: r.data.kode_lokasi, judul: r.data.zona === "DOCK" ? r.data.rak : `Zona ${r.data.zona} · ${r.data.rak}` } }));
      }
      setUlang(null);
    } catch (x) {
      umpanBalik(false);
      setErr(x.status === 404 ? `Kode ${kode} tidak terdaftar sebagai ${aktifSlot === "barang" ? "barang" : "lokasi"}.` : x.message);
    } finally { setCari(false); }
  };

  const jml = Number(jumlah);
  const minJml = jenis === "opname" ? 0 : 1;
  const jumlahValid = jumlah !== "" && Number.isInteger(jml) && jml >= minJml && (tersedia == null || jenis === "opname" || jml <= tersedia);
  const siap = slots.every((s) => nilai[s]) && !ulang && jumlahValid;

  const submit = async () => {
    setKirim(true); setErr("");
    try {
      const body = { jenis_aktivitas: jenis, kode_barang: nilai.barang.kode, jumlah: jml, id_dokumen: dokumen?.id_dokumen };
      if (nilai.asal) body.kode_lokasi_asal = nilai.asal.kode;
      if (nilai.tujuan) body.kode_lokasi_tujuan = nilai.tujuan.kode;
      if (nilai.lokasi) body.kode_lokasi = nilai.lokasi.kode;
      const r = await api.post("/api/aktivitas", body);
      umpanBalik(true);
      setHasil(r.data);
      if (dokumen) setDokumen((d) => ({ ...d, jumlah_aktivitas: (d.jumlah_aktivitas || 0) + 1 }));
    } catch (x) {
      umpanBalik(false);
      setErr(x.message);
      if (x.status === 409 && /sudah ditutup/.test(x.message)) setDokumen(null);
    } finally { setKirim(false); }
  };

  const berikutnya = () => {
    // lokasi dipertahankan agar barang berikutnya di rak yang sama lebih cepat dicatat
    setNilai((v) => { const n = { ...v }; delete n.barang; return n; });
    setJumlah(""); setHasil(null); setErr("");
  };

  const selesaikanDokumen = async () => {
    setBusyTutup(true);
    try {
      const r = await api.patch(`/api/dokumen/${dokumen.id_dokumen}/selesai`);
      toast.success(r.message);
      setDokumen(null); setNilai({}); setJumlah(""); setHasil(null);
    } catch (x) { toast.error(x.message); }
    finally { setBusyTutup(false); setTutupDok(false); }
  };

  const scanJudul = useMemo(() => aktifSlot && (aktifSlot === "barang" ? "Pindai label barang" : `Pindai label ${SLOT_LABEL[aktifSlot].toLowerCase()}`), [aktifSlot]);

  if (!j) return <NotFound />;

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link to="/" className="-ml-2 rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Kembali ke beranda"><ArrowLeft className="h-5 w-5" /></Link>
        <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700"><j.icon className="h-5 w-5" /></div>
        <h1 className="text-lg font-semibold text-slate-900">{j.italic ? <em>{j.label}</em> : j.label}</h1>
      </div>

      {j.dokumen && !dokumen ? (
        <PilihDokumen jenisDok={j.dokumen} onPilih={setDokumen} />
      ) : hasil ? (
        /* ---------- Konfirmasi ---------- */
        <div className="mx-auto max-w-xl space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-white p-5 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50"><CheckCircle2 className="h-8 w-8 text-emerald-600" /></div>
            <p className="mt-3 text-lg font-semibold text-slate-900">Data tersimpan</p>
            <p className="text-sm text-slate-500">Supervisor sudah dapat melihatnya.</p>
            <dl className="mt-4 space-y-1.5 rounded-xl bg-slate-50 p-3 text-left text-sm">
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Barang</dt><dd className="text-right font-medium text-slate-900">{hasil.nama_barang}</dd></div>
              {hasil.lokasi_asal && <div className="flex justify-between"><dt className="text-slate-500">Dari</dt><dd className="font-mono">{hasil.lokasi_asal}</dd></div>}
              {hasil.lokasi_tujuan && <div className="flex justify-between"><dt className="text-slate-500">{jenis === "opname" ? "Lokasi" : "Ke"}</dt><dd className="font-mono">{hasil.lokasi_tujuan}</dd></div>}
              <div className="flex justify-between"><dt className="text-slate-500">{jenis === "opname" ? "Hasil hitung" : "Jumlah"}</dt><dd className="font-medium">{angka(hasil.jumlah)} {hasil.satuan}</dd></div>
              {hasil.no_dokumen && <div className="flex justify-between"><dt className="text-slate-500">Dokumen</dt><dd className="font-mono">{hasil.no_dokumen}</dd></div>}
              <div className="flex justify-between"><dt className="text-slate-500">Waktu</dt><dd>{jam(hasil.waktu)}</dd></div>
            </dl>
          </div>
          <Button size="lg" icon={ScanLine} className="w-full" onClick={berikutnya}>Pindai barang berikutnya</Button>
          <Link to="/" className="block"><Button size="lg" variant="secondary" className="w-full">Kembali ke menu</Button></Link>
        </div>
      ) : (
        /* ---------- Formulir pemindaian ---------- */
        <div className="space-y-3">
          {/* tablet dan laptop: hasil pindai di kiri; kamera, lalu jumlah, di kanan */}
          {dokumen && (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm">
              <FileText className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="min-w-0 flex-1 truncate" title={dokumen.mitra}><span className="font-mono font-semibold">{dokumen.no_dokumen}</span> <span className="text-slate-500">· {dokumen.mitra}</span></span>
              <button onClick={() => setTutupDok(true)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50">Selesai</button>
              <button onClick={() => { setDokumen(null); setNilai({}); }} className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100">Ganti</button>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2 md:grid-rows-[auto_1fr] md:items-start md:gap-x-4">
          <div className="min-w-0 space-y-3 empty:hidden md:col-start-2 md:row-start-1">
          <Scanner aktif={!!aktifSlot} judul={scanJudul} onScan={onScan} />
          {cari && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Mencari kode…</p>}
          {err && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">
              <span className="flex-1">{err}</span>
              <button onClick={() => setErr("")} aria-label="Tutup pesan"><X className="h-4 w-4" /></button>
            </div>
          )}

          </div>

          <div className="min-w-0 space-y-3 md:col-start-1 md:row-span-2 md:row-start-1">
          {j.tetap?.asal && <Tetap label="Dari" kode={j.tetap.asal} />}
          {slots.map((s) => (
            <Slot key={s} label={SLOT_LABEL[s]} nilai={nilai[s]} aktif={aktifSlot === s} onUlang={() => { setUlang(s); setErr(""); }} />
          ))}
          {j.tetap?.tujuan && <Tetap label="Ke" kode={j.tetap.tujuan} />}

          </div>

          <div className={`min-w-0 space-y-3 empty:hidden md:col-start-2 ${aktifSlot || err || cari ? "md:row-start-2" : "md:row-span-2 md:row-start-1"}`}>
          {slots.every((s) => nilai[s]) && !ulang && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <label htmlFor="jumlah" className="block text-sm font-medium text-slate-700">
                {jenis === "opname" ? "Jumlah hasil hitung fisik" : "Jumlah"} {nilai.barang?.satuan && <span className="text-slate-400">({nilai.barang.satuan})</span>}
              </label>
              <div className="mt-2 flex items-center gap-2">
                <button type="button" onClick={() => setJumlah(String(Math.max(minJml, (Number(jumlah) || 0) - 1)))} className="flex h-14 w-14 items-center justify-center rounded-xl border border-slate-300 text-slate-700 active:bg-slate-100" aria-label="Kurangi"><Minus className="h-5 w-5" /></button>
                <input id="jumlah" type="number" inputMode="numeric" min={minJml} value={jumlah} autoFocus onChange={(e) => setJumlah(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && siap && !kirim && submit()}
                  className="h-14 min-w-0 flex-1 rounded-xl border border-slate-300 text-center text-2xl font-semibold focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100" placeholder="0" />
                <button type="button" onClick={() => setJumlah(String((Number(jumlah) || 0) + 1))} className="flex h-14 w-14 items-center justify-center rounded-xl border border-slate-300 text-slate-700 active:bg-slate-100" aria-label="Tambah"><Plus className="h-5 w-5" /></button>
              </div>
              {jenis === "opname"
                ? <p className="mt-2 text-xs text-slate-500">Hitung barang di rak lalu isi jumlah sebenarnya, termasuk 0 bila kosong.</p>
                : tersedia != null && (
                  <p className={`mt-2 text-sm ${jml > tersedia ? "font-medium text-red-600" : "text-slate-500"}`}>
                    Tersedia di {lokasiAsal}: {angka(tersedia)} {nilai.barang?.satuan}{jml > tersedia && " — jumlah melebihi stok"}
                  </p>
                )}
            </div>
          )}

          {slots.every((s) => nilai[s]) && !ulang && (
            <Button size="lg" icon={Send} className="w-full" disabled={!siap} loading={kirim} onClick={submit}>Kirim</Button>
          )}
          </div>
          </div>
        </div>
      )}

      <ConfirmDialog open={tutupDok} loading={busyTutup} title="Selesaikan dokumen?" confirmText="Ya, selesai"
        message={dokumen && <>Dokumen <strong>{dokumen.no_dokumen}</strong> ditandai selesai dan tidak dapat ditambah barang lagi. Supervisor akan memverifikasinya.</>}
        onConfirm={selesaikanDokumen} onClose={() => setTutupDok(false)} />
    </>
  );
}
