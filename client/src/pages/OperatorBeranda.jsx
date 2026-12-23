import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, History } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { sapaan, hariIni } from "../lib/format";
import { JENIS } from "../lib/jenis";

export default function OperatorBeranda() {
  const { user } = useAuth();
  const [n, setN] = useState(null);
  useEffect(() => { api.get("/api/aktivitas", { dari: hariIni(), limit: 1 }).then((r) => setN(r.meta.total)).catch(() => {}); }, []);
  return (
    <>
      <h1 className="text-xl font-semibold text-slate-900">{sapaan()}, {user.nama.split(" ")[0]}</h1>
      <p className="mt-1 text-sm text-slate-500">Pilih aktivitas yang sedang Anda kerjakan.</p>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {JENIS.map((j) => (
          <li key={j.id}>
            <Link to={`/aktivitas/${j.id}`} className="flex h-full items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition active:scale-[0.99] hover:border-blue-300 hover:shadow-md">
              <div className="rounded-xl bg-blue-50 p-3 text-blue-700"><j.icon className="h-6 w-6" aria-hidden /></div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-slate-900">
                  {j.italic ? <em>{j.label}</em> : j.label}
                  {j.en && <span className="font-normal text-slate-500"> (<em>{j.en}</em>)</span>}
                </div>
                <div className="text-sm text-slate-500">{j.desc}</div>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-300" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {n != null && (
        <Link to="/riwayat" className="mt-5 flex items-center gap-3 rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-600 hover:bg-slate-200/70">
          <History className="h-5 w-5 text-slate-400" />
          <span className="flex-1">Hari ini Anda mencatat <strong className="text-slate-900">{n}</strong> aktivitas.</span>
          <span className="font-medium text-blue-700">Lihat riwayat</span>
        </Link>
      )}
    </>
  );
}
