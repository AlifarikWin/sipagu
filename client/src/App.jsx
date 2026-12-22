import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { AppLayout, OperatorLayout } from "./components/Layout";
import { Spinner } from "./components/ui";
import Login from "./pages/Login";
import Beranda from "./pages/Beranda";
import OperatorBeranda from "./pages/OperatorBeranda";
import Aktivitas from "./pages/Aktivitas";
import AktivitasLog from "./pages/AktivitasLog";
import Stok from "./pages/Stok";
import Riwayat from "./pages/Riwayat";
import Peringatan from "./pages/Peringatan";
import Dokumen from "./pages/Dokumen";
import Laporan from "./pages/Laporan";
import UjiLatensi from "./pages/UjiLatensi";
import Barang from "./pages/Barang";
import Kategori from "./pages/Kategori";
import Lokasi from "./pages/Lokasi";
import Pengguna from "./pages/Pengguna";
import Profil from "./pages/Profil";
import CetakLabel from "./pages/CetakLabel";
import NotFound from "./pages/NotFound";

function Guard({ roles, children }) {
  const { user } = useAuth();
  if (roles && !roles.includes(user.peran)) return <NotFound akses />;
  return children;
}

export default function App() {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner label="Menyiapkan SIPAGU…" />;
  if (!user) {
    return (
      <Routes>
        <Route path="/masuk" element={<Login />} />
        <Route path="*" element={<Navigate to="/masuk" replace state={{ dari: loc.pathname }} />} />
      </Routes>
    );
  }
  if (user.peran === "operator") {
    return (
      <Routes>
        <Route path="/masuk" element={<Navigate to="/" replace />} />
        <Route element={<OperatorLayout />}>
          <Route index element={<OperatorBeranda />} />
          <Route path="aktivitas/:jenis" element={<Aktivitas />} />
          <Route path="riwayat" element={<Riwayat />} />
          <Route path="profil" element={<Profil />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    );
  }
  return (
    <Routes>
      <Route path="/masuk" element={<Navigate to="/" replace />} />
      <Route path="/cetak-label" element={<Guard roles={["supervisor"]}><CetakLabel /></Guard>} />
      <Route element={<AppLayout />}>
        <Route index element={<Beranda />} />
        <Route path="aktivitas" element={<AktivitasLog />} />
        <Route path="stok" element={<Stok />} />
        <Route path="peringatan" element={<Peringatan />} />
        <Route path="dokumen" element={<Dokumen />} />
        <Route path="laporan" element={<Guard roles={["manajer"]}><Laporan /></Guard>} />
        <Route path="uji-latensi" element={<Guard roles={["supervisor"]}><UjiLatensi /></Guard>} />
        <Route path="barang" element={<Barang />} />
        <Route path="kategori" element={<Guard roles={["supervisor"]}><Kategori /></Guard>} />
        <Route path="lokasi" element={<Lokasi />} />
        <Route path="pengguna" element={<Guard roles={["supervisor"]}><Pengguna /></Guard>} />
        <Route path="profil" element={<Profil />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
