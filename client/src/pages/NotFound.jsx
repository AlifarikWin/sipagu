import { Link } from "react-router-dom";
import { Compass, ShieldAlert } from "lucide-react";
import { EmptyState, Button } from "../components/ui";

export default function NotFound({ akses }) {
  return (
    <EmptyState icon={akses ? ShieldAlert : Compass}
      title={akses ? "Halaman ini tidak tersedia untuk peran Anda" : "Halaman tidak ditemukan"}
      message={akses ? "Hubungi supervisor bila Anda memerlukan akses." : "Alamat yang Anda buka tidak ada atau sudah dipindahkan."}
      action={<Link to="/"><Button variant="secondary">Kembali ke Beranda</Button></Link>} />
  );
}
