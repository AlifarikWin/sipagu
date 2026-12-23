import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, Bell, CheckCircle2, Circle, Clock3, Gauge, Printer, Boxes, MapPin, Tags, Target, Users, ScanLine } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { usePeringatan } from "../context/PeringatanContext";
import { api } from "../lib/api";
import { angka, sapaan, relatif, PERAN_LABEL } from "../lib/format";
import { useSocketEvent } from "../lib/useSocketEvent";
import { useReconnect } from "../lib/useReconnect";
import { JENIS_PER, TINGKAT, objek } from "../lib/peringatan";
import { Card, PageHeader, Spinner } from "../components/ui";
import { ConnectionStatus } from "../components/Layout";
import Feed from "../components/Feed";

/** Kartu indikator (Gambar 3.8). */
function KartuKpi({ icon: Icon, label, nilai, satuan, ket, target, baik, to }) {
  const isi = (
    <Card className={`h-full p-4 ${to ? "transition hover:border-blue-300 hover:shadow" : ""}`}>
      <div className="flex items-center gap-2 text-sm text-slate-500"><Icon className="h-4 w-4 shrink-0" aria-hidden /><span className="leading-tight">{label}</span></div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className={`text-2xl font-semibold tabular-nums ${nilai == null ? "text-slate-300" : "text-slate-900"}`}>{nilai == null ? "–" : nilai}</span>
        {nilai != null && satuan && <span className="text-sm text-slate-500">{satuan}</span>}
      </div>
      <div className="mt-1 text-xs text-slate-500">
        {target != null && nilai != null
          ? <span className={baik ? "text-emerald-700" : "text-amber-700"}><Target className="mr-1 inline h-3 w-3" />target {target}{satuan ? ` ${satuan}` : ""}</span>
          : ket}
      </div>
    </Card>
  );
  return to ? <Link to={to} className="block h-full">{isi}</Link> : isi;
}

function GrafikJam({ data }) {
  const now = new Date().getHours();
  const aktif = data.filter((d) => d.masuk || d.keluar).map((d) => d.jam);
  const dari = Math.min(7, ...aktif), sampai = Math.max(17, now, ...aktif);
  const rows = data.filter((d) => d.jam >= dari && d.jam <= sampai);
  const max = Math.max(1, ...rows.map((d) => Math.max(d.masuk, d.keluar)));
  return (
    <div>
      <div className="flex h-40 items-end gap-1.5" role="img" aria-label="Grafik unit masuk dan keluar per jam hari ini">
        {rows.map((d) => (
          <div key={d.jam} className="group relative flex h-full flex-1 flex-col justify-end">
            <div className="flex items-end justify-center gap-0.5">
              <div className="w-1/2 max-w-3 rounded-t bg-emerald-500" style={{ height: `${(d.masuk / max) * 136}px` }} />
              <div className="w-1/2 max-w-3 rounded-t bg-violet-500" style={{ height: `${(d.keluar / max) * 136}px` }} />
            </div>
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white group-hover:block">
              {String(d.jam).padStart(2, "0")}.00 · masuk {angka(d.masuk)} · keluar {angka(d.keluar)}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5 border-t border-slate-200 pt-1">
        {rows.map((d) => <div key={d.jam} className={`flex-1 text-center text-[10px] tabular-nums ${d.jam === now ? "font-semibold text-blue-700" : "text-slate-400"}`}>{String(d.jam).padStart(2, "0")}</div>)}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Unit masuk (penerimaan)</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-violet-500" /> Unit keluar (pengiriman)</span>
      </div>
    </div>
  );
}

function KotakZona({ judul, isi, aktivitas, pct, to }) {
  return (
    <Link to={to} className="block rounded-xl border border-slate-200 p-3 transition hover:border-blue-300">
      <div className="font-semibold text-slate-900">{judul}</div>
      <div className="text-xs text-slate-500">aktif hari ini: {angka(aktivitas)}</div>
      {pct != null && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full ${pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-blue-600"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      <div className="mt-1.5 text-xs text-slate-600">{isi}</div>
    </Link>
  );
}

function PanelPeringatan({ data, bolehTangani }) {
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Bell className="h-4 w-4 text-red-600" /> Panel peringatan</h2>
        <Link to="/peringatan" className="-my-1.5 inline-flex items-center gap-1 py-1.5 text-sm font-medium text-blue-700">Semua <ArrowRight className="h-4 w-4" /></Link>
      </div>
      {data.daftar.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
          <CheckCircle2 className="h-8 w-8 text-emerald-500" />
          <p className="mt-2 font-medium text-slate-700">Tidak ada peringatan aktif</p>
          <p className="mt-1 text-sm text-slate-500">Peringatan muncul otomatis saat stok di bawah minimum, barang lama di DOCK-IN, atau hasil <em>stock opname</em> berselisih.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {data.daftar.map((p) => {
            const J = JENIS_PER[p.jenis];
            return (
              <li key={p.id_peringatan}>
                <Link to={`/peringatan?id=${p.id_peringatan}`} className={`block border-l-4 px-4 py-3 hover:bg-slate-50 ${TINGKAT[p.tingkat].garis}`}>
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                    <J.icon className="h-4 w-4 shrink-0 text-slate-500" /> {J.label}
                    <span className="font-mono text-xs text-slate-500">{objek(p)}</span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-sm text-slate-600">{p.pesan}</p>
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className="text-slate-400">{relatif(p.dibuat_pada)}</span>
                    <span className="font-medium text-blue-700">{bolehTangani ? "Tindak lanjuti" : "Lihat rincian"} ›</span>
                  </div>
                </Link>
              </li>
            );
          })}
          {data.aktif > data.daftar.length && <li className="px-4 py-2 text-xs text-slate-500">dan {data.aktif - data.daftar.length} peringatan lainnya</li>}
        </ul>
      )}
    </Card>
  );
}

function LangkahMemulai({ r }) {
  const langkah = [
    { done: r.kategori > 0, label: "Buat kategori barang", to: "/kategori", icon: Tags },
    { done: r.barang > 0, label: "Daftarkan barang beserta kodenya", to: "/barang", icon: Boxes },
    { done: r.lokasi > 2, label: "Atur lokasi rak di gudang", to: "/lokasi", icon: MapPin },
    { done: false, label: "Cetak label barcode barang dan rak", to: "/barang", icon: Printer, opsional: true },
    { done: r.pengguna_aktif > 1, label: "Buat akun untuk operator", to: "/pengguna", icon: Users },
  ];
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-slate-900">Langkah memulai</h2>
      <p className="mt-1 text-sm text-slate-500">Siapkan data berikut sebelum operator mulai bekerja. Kartu ini hilang setelah aktivitas pertama tercatat.</p>
      <ol className="mt-3 grid gap-1 sm:grid-cols-2 lg:grid-cols-5">
        {langkah.map((l, i) => (
          <li key={i}>
            <Link to={l.to} className="group flex h-full items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-slate-50">
              {l.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label="Selesai" /> : <Circle className="h-5 w-5 shrink-0 text-slate-300" aria-label="Belum" />}
              <span className={`text-sm ${l.done ? "text-slate-500 line-through decoration-slate-300" : "text-slate-700"}`}>{l.label}{l.opsional && <span className="text-slate-400"> (opsional)</span>}</span>
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** Dashboard pemantauan real-time untuk Supervisor dan Manajer (Gambar 3.8, KF-13). */
export default function Beranda() {
  const { user } = useAuth();
  const { versi } = usePeringatan();
  const [d, setD] = useState(null);
  const [ringkasan, setRingkasan] = useState(null);
  const [baru, setBaru] = useState(new Set());
  const timer = useRef(null);

  const load = useCallback(() => api.get("/api/dashboard").then((r) => setD(r.data)).catch(() => {}), []);
  useEffect(() => {
    if (user.peran === "supervisor") api.get("/api/ringkasan").then((r) => setRingkasan(r.data)).catch(() => {});
    const t = setInterval(() => setD((x) => (x ? { ...x } : x)), 30000); // perbarui label waktu relatif
    return () => { clearInterval(t); clearTimeout(timer.current); };
  }, [user.peran]);
  useEffect(() => { load(); }, [load, versi]);

  const jadwalMuat = () => { clearTimeout(timer.current); timer.current = setTimeout(load, 600); };
  useSocketEvent("aktivitas:baru", (a) => {
    setD((x) => x && ({ ...x, terkini: [a, ...x.terkini.filter((t) => t.id_aktivitas !== a.id_aktivitas)].slice(0, 15) }));
    setBaru((s) => new Set(s).add(a.id_aktivitas));
    setTimeout(() => setBaru((s) => { const n = new Set(s); n.delete(a.id_aktivitas); return n; }), 2500);
    jadwalMuat();
  });
  useSocketEvent("stok:berubah", jadwalMuat);
  useReconnect(load);

  if (!d) return <Spinner />;
  const k = d.kpi, t = k.target;
  const tampilLangkah = user.peran === "supervisor" && ringkasan && d.terkini.length === 0;
  const zonaPct = (z) => (z.kapasitas ? Math.min(100, Math.round((z.terisi / z.kapasitas) * 100)) : 0);

  return (
    <>
      <PageHeader title={`${sapaan()}, ${user.nama.split(" ")[0]}`}
        description={<span className="inline-flex flex-wrap items-center gap-x-3"><span><em>Dashboard</em> pemantauan gudang · {PERAN_LABEL[user.peran]}</span> <ConnectionStatus /></span>} />
      <div className="space-y-5">
        {tampilLangkah && <LangkahMemulai r={ringkasan} />}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 xl:grid-cols-5 [&>*]:sm:col-span-2 [&>*:nth-child(n+4)]:sm:col-span-3 [&>*:last-child]:col-span-2 [&>*:last-child]:sm:col-span-3 [&>*]:xl:!col-span-1">
          <KartuKpi icon={Activity} label="Aktivitas hari ini" nilai={angka(d.hari_ini.aktivitas)}
            ket={`${angka(d.hari_ini.unit_masuk)} unit masuk · ${angka(d.hari_ini.unit_keluar)} keluar`} to="/aktivitas" />
          <KartuKpi icon={Gauge} label={<><em>Throughput</em> per jam</>} nilai={angka(k.throughput_sejam)} satuan="unit"
            ket="60 menit terakhir" target={t.throughput_per_jam} baik={k.throughput_sejam >= t.throughput_per_jam} />
          <KartuKpi icon={Clock3} label={<><em>Dock-to-stock</em></>} nilai={k.dock_to_stock_menit.nilai == null ? null : angka(k.dock_to_stock_menit.nilai)} satuan="menit"
            ket="rata-rata hari ini" target={t.dock_to_stock_menit} baik={k.dock_to_stock_menit.nilai <= t.dock_to_stock_menit} />
          <KartuKpi icon={ScanLine} label={<>Akurasi <em>picking</em></>} nilai={k.akurasi_picking.nilai == null ? null : angka(k.akurasi_picking.nilai)} satuan="%"
            ket={k.akurasi_picking.total ? `${k.akurasi_picking.total} pengambilan hari ini` : "belum ada pengambilan hari ini"}
            target={t.akurasi_picking} baik={k.akurasi_picking.nilai >= t.akurasi_picking} />
          <KartuKpi icon={Bell} label="Peringatan aktif" nilai={angka(d.peringatan.aktif)} ket={d.peringatan.aktif ? "perlu ditindaklanjuti" : "semua tertangani"} to="/peringatan" />
        </div>

        <div className="grid gap-5 lg:grid-cols-5 lg:grid-rows-[auto_auto_1fr] lg:items-start">
          <Card className="overflow-hidden lg:col-span-3 lg:row-span-3">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Activity className="h-4 w-4 text-blue-700" /> Umpan aktivitas <em className="font-normal text-slate-500">real-time</em></h2>
              <Link to="/aktivitas" className="-my-1.5 inline-flex items-center gap-1 py-1.5 text-sm font-medium text-blue-700">Semua <ArrowRight className="h-4 w-4" /></Link>
            </div>
            <Feed rows={d.terkini} baru={baru} kosong={
              <div className="px-4 py-12 text-center">
                <p className="font-medium text-slate-700">Belum ada aktivitas yang tercatat</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">Setiap aktivitas yang dikirim operator dari ponsel akan muncul di sini saat itu juga, tanpa memuat ulang halaman.</p>
              </div>} />
          </Card>
          <div className="lg:col-span-2"><PanelPeringatan data={d.peringatan} bolehTangani={user.peran === "supervisor"} /></div>
          <Card className="p-4 lg:col-span-2">
            <h2 className="mb-4 font-semibold text-slate-900">Grafik <em>throughput</em> per jam hari ini</h2>
            <GrafikJam data={d.per_jam} />
          </Card>
          <Card className="p-4 lg:col-span-2">
            <h2 className="mb-3 font-semibold text-slate-900">Status zona gudang</h2>
            <div className="flex flex-wrap gap-2 [&>*]:grow [&>*]:basis-28">
              {d.zona.map((z) => (
                <KotakZona key={z.zona} judul={`Zona ${z.zona}`} aktivitas={z.aktivitas} pct={zonaPct(z)} to={`/stok?zona=${encodeURIComponent(z.zona)}`}
                  isi={`${angka(z.terisi)} / ${angka(z.kapasitas)} unit (${zonaPct(z)}%)`} />
              ))}
              {d.dock.map((x) => (
                <KotakZona key={x.kode} judul={x.kode} aktivitas={x.aktivitas} to={`/stok?zona=DOCK`}
                  isi={x.terisi ? `${angka(x.terisi)} unit, ${x.barang} barang ${x.kode === "DOCK-IN" ? "menunggu penempatan" : "siap dikirim"}` : "kosong"} />
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
