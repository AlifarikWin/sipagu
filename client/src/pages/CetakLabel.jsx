import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import JsBarcode from "jsbarcode";
import { ArrowLeft, Printer } from "lucide-react";
import { Button, EmptyState } from "../components/ui";

const UKURAN = {
  kecil: { label: "Kecil (50 × 25 mm)", w: "50mm", h: "25mm", bar: 1.4, tinggi: 34, font: 11 },
  besar: { label: "Besar (70 × 35 mm)", w: "70mm", h: "35mm", bar: 2, tinggi: 52, font: 14 },
};

function Label({ kode, nama, u }) {
  const ref = useRef(null);
  useEffect(() => {
    JsBarcode(ref.current, kode, { format: "CODE128", width: u.bar, height: u.tinggi, fontSize: u.font, margin: 0, font: "monospace", textMargin: 2 });
  }, [kode, u]);
  return (
    <div className="flex flex-col items-center justify-center overflow-hidden border border-dashed border-slate-300 bg-white p-1.5 print:border-slate-400" style={{ width: u.w, height: u.h, breakInside: "avoid" }}>
      <div className="w-full truncate text-center text-[9px] font-medium leading-tight text-slate-700">{nama}</div>
      <svg ref={ref} className="max-w-full" />
    </div>
  );
}

export default function CetakLabel() {
  const { state } = useLocation();
  const [ukuran, setUkuran] = useState("kecil");
  const [salinan, setSalinan] = useState(1);
  const items = state?.items || [];
  const kembali = state?.jenis === "lokasi" ? "/lokasi" : "/barang";
  if (!items.length) {
    return <div className="p-6"><EmptyState title="Belum ada label yang dipilih" message="Buka halaman Barang atau Lokasi, centang data yang ingin dicetak, lalu tekan Cetak label."
      action={<Link to="/barang"><Button variant="secondary">Ke halaman Barang</Button></Link>} /></div>;
  }
  const u = UKURAN[ukuran];
  const semua = items.flatMap((it) => Array.from({ length: salinan }, () => it));
  return (
    <div className="min-h-full bg-slate-100 print:bg-white">
      <div className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
          <Link to={kembali} className="inline-flex items-center gap-1 text-sm font-medium text-blue-700"><ArrowLeft className="h-4 w-4" /> Kembali</Link>
          <div className="text-sm text-slate-600">{items.length} label {state.jenis} · total {semua.length} lembar</div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select value={ukuran} onChange={(e) => setUkuran(e.target.value)} aria-label="Ukuran label" className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
              {Object.entries(UKURAN).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-600">Salinan
              <input type="number" min="1" max="20" value={salinan} onChange={(e) => setSalinan(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} className="h-10 w-16 rounded-lg border border-slate-300 px-2 text-sm" />
            </label>
            <Button icon={Printer} onClick={() => window.print()}>Cetak</Button>
          </div>
        </div>
        <p className="mx-auto max-w-5xl px-4 pb-3 text-xs text-slate-500">Tip: pada jendela cetak, atur skala ke 100% (ukuran sebenarnya) agar label mudah dipindai.</p>
      </div>
      <div className="mx-auto flex max-w-5xl flex-wrap gap-2 p-4 print:max-w-none print:p-0">
        {semua.map((it, i) => <Label key={i} kode={it.kode} nama={it.nama} u={u} />)}
      </div>
    </div>
  );
}
