import { useEffect, useId, useRef, useState } from "react";
import { Camera, CameraOff, Keyboard, Loader2, ShieldAlert } from "lucide-react";

/** Bunyi "bip" singkat dan getaran sebagai umpan balik pemindaian. */
function umpanBalik(ok = true) {
  try { navigator.vibrate?.(ok ? 60 : [80, 60, 80]); } catch { /* abaikan */ }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = umpanBalik.ctx || (umpanBalik.ctx = new Ctx());
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = ok ? 1250 : 330;
    g.gain.value = 0.08;
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + (ok ? 0.09 : 0.25));
  } catch { /* abaikan */ }
}
export { umpanBalik };

/**
 * Pemindai barcode: kamera ponsel (html5-qrcode, Code 128 dan QR) + isian manual.
 * Isian manual juga menerima pemindai barcode USB/Bluetooth yang bekerja seperti papan ketik.
 */
export default function Scanner({ aktif, judul, onScan }) {
  const id = "pemindai-" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const ref = useRef(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const [mode, setMode] = useState(() => (window.isSecureContext && navigator.mediaDevices ? "kamera" : "manual"));
  const [status, setStatus] = useState("siap");
  const [manual, setManual] = useState("");
  const inputRef = useRef(null);
  const aman = window.isSecureContext && !!navigator.mediaDevices;

  useEffect(() => {
    if (!aktif || mode !== "kamera") return;
    let stopped = false, inst = null, last = { kode: "", t: 0 };
    setStatus("memuat");
    (async () => {
      const { Html5Qrcode, Html5QrcodeSupportedFormats: F } = await import("html5-qrcode");
      if (stopped) return;
      inst = new Html5Qrcode(id, { formatsToSupport: [F.CODE_128, F.QR_CODE, F.CODE_39, F.EAN_13], verbose: false });
      ref.current = inst;
      try {
        await inst.start({ facingMode: "environment" }, { fps: 12, qrbox: (w, h) => ({ width: Math.floor(w * 0.85), height: Math.floor(Math.min(h, w) * 0.45) }), aspectRatio: 1.6 },
          (text) => {
            const kode = text.trim().toUpperCase();
            if (kode === last.kode && Date.now() - last.t < 2000) return; // cegah pindai ganda
            last = { kode, t: Date.now() };
            umpanBalik(true);
            onScanRef.current(kode);
          }, () => {});
        if (!stopped) setStatus("aktif");
        else inst.stop().catch(() => {});
      } catch (e) {
        if (!stopped) setStatus(/NotAllowed|Permission/i.test(String(e)) ? "ditolak" : "gagal");
      }
    })();
    return () => {
      stopped = true;
      const i = inst;
      if (i?.isScanning) i.stop().then(() => i.clear()).catch(() => {});
    };
  }, [aktif, mode, id]);

  useEffect(() => { if (aktif && mode === "manual") setTimeout(() => inputRef.current?.focus(), 50); }, [aktif, mode]);

  const kirimManual = (e) => {
    e.preventDefault();
    const k = manual.trim().toUpperCase();
    if (!k) return;
    setManual("");
    onScan(k);
  };

  if (!aktif) return null;
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
        <p className="text-sm font-semibold text-slate-800">{judul}</p>
        {aman && (
          <button type="button" onClick={() => setMode(mode === "kamera" ? "manual" : "kamera")}
            className="inline-flex items-center gap-1.5 -my-1.5 rounded-lg px-2 py-2.5 text-xs font-medium text-blue-700 hover:bg-blue-50">
            {mode === "kamera" ? <><Keyboard className="h-4 w-4" /> Ketik kode</> : <><Camera className="h-4 w-4" /> Pakai kamera</>}
          </button>
        )}
      </div>

      {mode === "kamera" && (
        <div className="relative bg-slate-900">
          <div id={id} className="aspect-[1.6] w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
          {status !== "aktif" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm text-slate-200">
              {status === "memuat" && <><Loader2 className="h-6 w-6 animate-spin" /> Menyalakan kamera…</>}
              {status === "ditolak" && <><CameraOff className="h-6 w-6" /> Izin kamera ditolak. Izinkan kamera untuk situs ini di pengaturan peramban, atau ketik kode secara manual.</>}
              {status === "gagal" && <><CameraOff className="h-6 w-6" /> Kamera tidak dapat dinyalakan. Gunakan tombol “Ketik kode”.</>}
            </div>
          )}
        </div>
      )}

      {!aman && (
        <div className="flex gap-2 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>Kamera hanya dapat dipakai lewat alamat <strong>https://</strong>. Buka SIPAGU dengan alamat HTTPS yang tampil di terminal server, atau ketik kode di bawah.</span>
        </div>
      )}

      {mode === "manual" && (
        <form onSubmit={kirimManual} className="flex gap-2 p-3">
          <input ref={inputRef} value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Ketik atau pindai kode, lalu Enter"
            autoCapitalize="characters" autoComplete="off" aria-label="Kode barcode"
            className="h-12 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 font-mono text-base uppercase focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100" />
          <button type="submit" className="h-12 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800">OK</button>
        </form>
      )}
    </div>
  );
}
