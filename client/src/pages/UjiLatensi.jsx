import { useEffect, useRef, useState } from "react";
import { Download, Pause, Play, Trash2 } from "lucide-react";
import { useSocketEvent } from "../lib/useSocketEvent";
import { angka, jam } from "../lib/format";
import { Button, Card, PageHeader } from "../components/ui";
import { JenisChip } from "../components/Feed";

const KUNCI = "sipagu-uji-latensi";
const muat = () => { try { return JSON.parse(localStorage.getItem(KUNCI) || "[]"); } catch { return []; } };

/**
 * Pencatat latensi siaran di sisi dashboard (Subbab 4.3.4): setiap event aktivitas:baru dicatat
 * waktu penyimpanannya di server dan waktu diterimanya di peramban ini.
 * Halaman ini harus dibuka pada laptop yang sama dengan server agar kedua jam sebanding.
 */
export default function UjiLatensi() {
  const [data, setData] = useState(muat);
  const [rekam, setRekam] = useState(true);
  const rekamRef = useRef(rekam);
  rekamRef.current = rekam;
  useEffect(() => { try { localStorage.setItem(KUNCI, JSON.stringify(data.slice(-2000))); } catch { /* penyimpanan peramban penuh atau dinonaktifkan */ } }, [data]);

  useSocketEvent("aktivitas:baru", (a) => {
    if (!rekamRef.current) return;
    const diterima = Date.now();
    const disimpan = new Date(a.waktu).getTime();
    setData((d) => [...d, { id: a.id_aktivitas, jenis: a.jenis_aktivitas, barang: a.nama_barang, operator: a.operator, disimpan, disiarkan: new Date(a.waktu_siar).getTime(), diterima, latensi: diterima - disimpan }]);
  });

  const lat = data.map((d) => d.latensi);
  const urut = [...lat].sort((a, b) => a - b);
  const rata = lat.length ? lat.reduce((s, x) => s + x, 0) / lat.length : null;
  const dibawah = lat.filter((x) => x < 2000).length;
  const iso = (t) => new Date(t).toISOString();

  const unduh = () => {
    const csv = "no;id_aktivitas;jenis;barang;operator;waktu_disimpan;waktu_disiarkan;waktu_diterima;latensi_ms\n" +
      data.map((d, i) => [i + 1, d.id, d.jenis, d.barang, d.operator, iso(d.disimpan), iso(d.disiarkan), iso(d.diterima), d.latensi].join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `latensi-dashboard-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const Stat = ({ label, nilai }) => <Card className="p-4"><div className="text-sm text-slate-500">{label}</div><div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{nilai}</div></Card>;
  return (
    <>
      <PageHeader title="Uji latensi siaran" description="Mengukur selisih waktu antara aktivitas disimpan server dan diterima dashboard ini (KNF-01, target kurang dari 2 detik)."
        actions={<div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={rekam ? Pause : Play} onClick={() => setRekam(!rekam)}>{rekam ? "Jeda" : "Lanjutkan"}</Button>
          <Button variant="secondary" icon={Download} onClick={unduh} disabled={!data.length}>Unduh CSV</Button>
          <Button variant="ghost" icon={Trash2} onClick={() => setData([])} disabled={!data.length}>Kosongkan</Button>
        </div>} />
      <Card className="mb-5 p-4 text-sm text-slate-600">
        <p className="font-medium text-slate-900">Cara melakukan pengukuran</p>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5">
          <li>Buka halaman ini di laptop yang menjalankan server, lalu biarkan tetap terbuka.</li>
          <li>Operator mencatat aktivitas dari ponsel seperti biasa, minimal 100 aktivitas.</li>
          <li>Setiap event yang diterima langsung tercatat di tabel. Unduh CSV untuk lampiran laporan.</li>
        </ol>
        <p className="mt-2 text-xs text-slate-500">Data tersimpan di peramban ini sampai dikosongkan. Pengukuran otomatis 100 aktivitas juga tersedia lewat perintah <code className="rounded bg-slate-100 px-1">npm run uji:latensi</code>.</p>
      </Card>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 [&>*:last-child]:lg:col-span-1">
        <Stat label="Event diterima" nilai={angka(lat.length)} />
        <Stat label="Rata-rata" nilai={rata == null ? "–" : `${rata.toFixed(1)} ms`} />
        <Stat label="Terkecil" nilai={urut.length ? `${urut[0]} ms` : "–"} />
        <Stat label="Terbesar" nilai={urut.length ? `${urut[urut.length - 1]} ms` : "–"} />
        <Stat label="Kurang dari 2 detik" nilai={lat.length ? `${((dibawah / lat.length) * 100).toFixed(1)}%` : "–"} />
      </div>
      <Card className="overflow-hidden">
        <div className="max-h-[28rem] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="hidden px-4 py-2 sm:table-cell">No</th><th className="px-4 py-2">Jenis</th><th className="px-4 py-2">Barang</th><th className="hidden px-4 py-2 sm:table-cell">Disimpan</th><th className="hidden px-4 py-2 sm:table-cell">Diterima</th><th className="px-4 py-2 text-right">Latensi</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {data.length === 0 ? <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">{rekam ? "Menunggu aktivitas dari operator…" : "Perekaman dijeda."}</td></tr> :
                [...data].reverse().slice(0, 300).map((d, i) => (
                  <tr key={`${d.id}-${i}`}>
                    <td className="hidden px-4 py-2 text-slate-500 sm:table-cell">{data.length - i}</td>
                    <td className="px-4 py-2"><JenisChip id={d.jenis} /></td>
                    <td className="px-4 py-2">{d.barang}</td>
                    <td className="hidden px-4 py-2 font-mono text-xs sm:table-cell">{jam(d.disimpan)}.{String(d.disimpan % 1000).padStart(3, "0")}</td>
                    <td className="hidden px-4 py-2 font-mono text-xs sm:table-cell">{jam(d.diterima)}.{String(d.diterima % 1000).padStart(3, "0")}</td>
                    <td className={`px-4 py-2 text-right font-semibold ${d.latensi < 2000 ? "text-emerald-700" : "text-red-700"}`}>{angka(d.latensi)} ms</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
