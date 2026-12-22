import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LogIn, Warehouse, ScanLine, Radio, BarChart3 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button, Input } from "../components/ui";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ username: "", password: "" });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const fe = {};
    if (!form.username.trim()) fe.username = "Nama pengguna wajib diisi.";
    if (!form.password) fe.password = "Kata sandi wajib diisi.";
    setErr(fe); setMsg("");
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      await login(form.username.trim(), form.password);
      const dari = loc.state?.dari;
      nav(dari && dari !== "/masuk" ? dari : "/", { replace: true });
    } catch (x) {
      setMsg(x.message);
      setErr(x.fields || {});
    } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-blue-800 p-12 text-blue-50 lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><Warehouse className="h-6 w-6" /></div>
          <span className="text-lg font-semibold">SIPAGU</span>
        </div>
        <div>
          <h2 className="text-3xl font-semibold leading-tight text-white">Setiap aktivitas gudang tercatat saat terjadi.</h2>
          <ul className="mt-8 space-y-4 text-blue-100">
            <li className="flex gap-3"><ScanLine className="h-5 w-5 shrink-0" /> <span>Pencatatan cepat dengan memindai <em>barcode</em> dari ponsel.</span></li>
            <li className="flex gap-3"><Radio className="h-5 w-5 shrink-0" /> <span>Aktivitas langsung tampil di layar pemantauan.</span></li>
            <li className="flex gap-3"><BarChart3 className="h-5 w-5 shrink-0" /> <span>Indikator kinerja dan peringatan otomatis.</span></li>
          </ul>
        </div>
        <p className="text-sm text-blue-200">Sistem Informasi Pemantauan Aktivitas Gudang · PT XYZ</p>
      </section>

      <section className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white"><Warehouse className="h-6 w-6" /></div>
            <div><div className="font-semibold">SIPAGU</div><div className="text-xs text-slate-500">Pemantauan Aktivitas Gudang</div></div>
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">Masuk</h1>
          <p className="mt-1 text-sm text-slate-500">Gunakan akun yang diberikan oleh supervisor gudang.</p>

          {msg && <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">{msg}</div>}

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <Input label="Nama pengguna" autoComplete="username" autoCapitalize="none" autoFocus
              value={form.username} error={err.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            <div className="relative">
              <Input label="Kata sandi" type={show ? "text" : "password"} autoComplete="current-password"
                value={form.password} error={err.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="pr-10" />
              <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-[30px] rounded p-1.5 text-slate-400 hover:text-slate-600"
                aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Button type="submit" size="lg" className="w-full" loading={busy} icon={LogIn}>Masuk</Button>
          </form>
          <p className="mt-6 text-center text-xs text-slate-500">Lupa kata sandi? Hubungi supervisor gudang untuk mengatur ulang.</p>
        </div>
      </section>
    </div>
  );
}
