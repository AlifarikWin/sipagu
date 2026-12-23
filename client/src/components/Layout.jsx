import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Activity, BarChart3, Bell, Boxes, FileCheck2, History, Home, Package, Timer, LogOut, MapPin, Menu, Tags, UserCog, UserCircle2, Users, X, Warehouse } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { onStatus } from "../lib/socket";
import { PERAN_LABEL } from "../lib/format";
import { usePeringatan } from "../context/PeringatanContext";

/** Menu navigasi per peran — dibuat sesedikit mungkin agar mudah dipahami pengguna baru. */
export const NAV = {
  supervisor: [
    { items: [{ to: "/", label: "Dashboard", icon: Home, end: true, italic: true }] },
    { group: "Pemantauan", items: [
      { to: "/aktivitas", label: "Aktivitas", icon: Activity },
      { to: "/stok", label: "Stok Barang", icon: Package },
      { to: "/peringatan", label: "Peringatan", icon: Bell, lencana: true },
      { to: "/dokumen", label: "Dokumen", icon: FileCheck2 },
    ] },
    { group: "Data Master", items: [
      { to: "/barang", label: "Barang", icon: Boxes },
      { to: "/kategori", label: "Kategori", icon: Tags },
      { to: "/lokasi", label: "Lokasi", icon: MapPin },
    ] },
    { group: "Pengaturan", items: [
      { to: "/pengguna", label: "Pengguna", icon: Users },
      { to: "/uji-latensi", label: "Uji latensi", icon: Timer },
    ] },
  ],
  manajer: [
    { items: [{ to: "/", label: "Dashboard", icon: Home, end: true, italic: true }] },
    { group: "Pemantauan", items: [
      { to: "/aktivitas", label: "Aktivitas", icon: Activity },
      { to: "/stok", label: "Stok Barang", icon: Package },
      { to: "/peringatan", label: "Peringatan", icon: Bell, lencana: true },
      { to: "/dokumen", label: "Dokumen", icon: FileCheck2 },
    ] },
    { group: "Kinerja", items: [{ to: "/laporan", label: "Laporan dan KPI", icon: BarChart3 }] },
    { group: "Data Gudang", items: [
      { to: "/barang", label: "Barang", icon: Boxes },
      { to: "/lokasi", label: "Lokasi", icon: MapPin },
    ] },
  ],
};

export function ConnectionStatus({ compact }) {
  const [s, setS] = useState("terputus");
  useEffect(() => onStatus(setS), []);
  const ok = s === "terhubung";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500" title={ok ? "Terhubung ke server secara langsung" : "Menyambungkan ulang ke server…"}>
      <span className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-500" : "animate-pulse bg-amber-500"}`} aria-hidden />
      {!compact && (ok ? "Terhubung" : "Menyambung…")}
    </span>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white"><Warehouse className="h-5 w-5" aria-hidden /></div>
      <div className="leading-tight">
        <div className="font-semibold text-slate-900">SIPAGU</div>
        <div className="text-[11px] text-slate-500">Pemantauan Aktivitas Gudang</div>
      </div>
    </div>
  );
}

const linkCls = ({ isActive }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`;

function SidebarContent({ onNavigate }) {
  const { user, logout } = useAuth();
  const { aktif } = usePeringatan();
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 py-5"><Brand /></div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3" aria-label="Navigasi utama">
        {NAV[user.peran].map((sec, i) => (
          <div key={i}>
            {sec.group && <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{sec.group}</div>}
            <div className="space-y-0.5">
              {sec.items.map((it) => (
                <NavLink key={it.to} to={it.to} end={it.end} className={linkCls} onClick={onNavigate}>
                  <it.icon className="h-[18px] w-[18px]" aria-hidden />
                  <span className="flex-1">{it.italic ? <em>{it.label}</em> : it.label}</span>
                  {it.lencana && aktif > 0 && (
                    <span className="min-w-5 rounded-full bg-red-600 px-1.5 text-center text-xs font-semibold leading-5 text-white" aria-label={`${aktif} peringatan aktif`}>{aktif > 99 ? "99+" : aktif}</span>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-slate-200 p-3">
        <div className="mb-2 flex items-center justify-between px-3">
          <ConnectionStatus />
        </div>
        <NavLink to="/profil" className={linkCls} onClick={onNavigate}>
          <UserCircle2 className="h-[18px] w-[18px]" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate">{user.nama}</span>
            <span className="block text-xs font-normal text-slate-500">{PERAN_LABEL[user.peran]}</span>
          </span>
        </NavLink>
        <button onClick={logout} className="mt-0.5 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700">
          <LogOut className="h-[18px] w-[18px]" aria-hidden /> Keluar
        </button>
      </div>
    </div>
  );
}

/** Ikon peringatan dengan lencana jumlah untuk kepala halaman di ponsel. */
function LoncengPeringatan() {
  const { aktif } = usePeringatan();
  return (
    <div className="flex items-center gap-1">
      <NavLink to="/peringatan" className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label={`Peringatan, ${aktif} aktif`}>
        <Bell className="h-5 w-5" />
        {aktif > 0 && <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-semibold leading-4 text-white">{aktif > 9 ? "9+" : aktif}</span>}
      </NavLink>
      <ConnectionStatus compact />
    </div>
  );
}

/** Tata letak untuk Supervisor dan Manajer: sidebar di layar lebar, menu geser di ponsel. */
export function AppLayout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  // menu geser ditutup dengan Escape, dan otomatis saat layar melebar menjadi tampilan sidebar
  useEffect(() => {
    if (!open) return;
    const esc = (e) => e.key === "Escape" && setOpen(false);
    const lebar = window.matchMedia("(min-width: 64rem)");
    const tutup = (e) => e.matches && setOpen(false);
    document.addEventListener("keydown", esc);
    lebar.addEventListener("change", tutup);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); lebar.removeEventListener("change", tutup); document.body.style.overflow = ""; };
  }, [open]);
  return (
    <div className="min-h-full">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block">
        <SidebarContent />
      </aside>
      <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} className="-ml-2 rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Buka menu">
          <Menu className="h-5 w-5" />
        </button>
        <Brand />
        <LoncengPeringatan />
      </header>
      <div inert={!open} className={`no-print fixed inset-0 z-40 overflow-hidden transition-[visibility] duration-300 lg:hidden ${open ? "visible" : "invisible"}`}>
          <div className={`absolute inset-0 bg-slate-900/40 transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`} onClick={() => setOpen(false)} />
          <aside className={`absolute inset-y-0 left-0 w-72 max-w-[85%] bg-white shadow-xl transition-transform duration-300 ease-out ${open ? "translate-x-0" : "-translate-x-full"}`}>
            <button onClick={() => setOpen(false)} className="absolute right-3 top-5 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Tutup menu">
              <X className="h-5 w-5" />
            </button>
            <SidebarContent onNavigate={() => setOpen(false)} />
          </aside>
      </div>
      <main className="lg:pl-64">
        <div key={loc.pathname} className="masuk-halaman mx-auto w-full max-w-[1920px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"><Outlet /></div>
      </main>
    </div>
  );
}

/** Tata letak untuk Operator: dioptimalkan untuk ponsel dengan navigasi bawah. */
export function OperatorLayout() {
  const loc = useLocation();
  const tab = ({ isActive }) => `flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium ${isActive ? "text-blue-700" : "text-slate-500"}`;
  return (
    <div className="flex min-h-full flex-col">
      <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Brand />
          <div className="flex items-center gap-3">
            <ConnectionStatus />
          </div>
        </div>
      </header>
      <main key={loc.pathname} className="masuk-halaman mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6"><Outlet /></main>
      <nav className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]" aria-label="Navigasi utama">
        <div className="mx-auto flex max-w-6xl">
          <NavLink to="/" end className={tab}><Home className="h-5 w-5" aria-hidden />Beranda</NavLink>
          <NavLink to="/riwayat" className={tab}><History className="h-5 w-5" aria-hidden />Riwayat</NavLink>
          <NavLink to="/profil" className={tab}><UserCog className="h-5 w-5" aria-hidden />Profil</NavLink>
        </div>
      </nav>
    </div>
  );
}
