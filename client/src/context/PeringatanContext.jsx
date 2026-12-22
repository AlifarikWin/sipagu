import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";
import { useSocketEvent } from "../lib/useSocketEvent";
import { useReconnect } from "../lib/useReconnect";

const Ctx = createContext({ aktif: 0, versi: 0, muatUlang: () => {} });

/**
 * Jumlah peringatan aktif untuk lencana menu, ditambah pemberitahuan singkat saat event peringatan:baru diterima.
 * "versi" naik setiap ada perubahan sehingga halaman lain dapat memuat ulang datanya.
 */
export function PeringatanProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const pantau = user && ["supervisor", "manajer"].includes(user.peran);
  const [aktif, setAktif] = useState(0);
  const [versi, setVersi] = useState(0);

  const muatUlang = useCallback(() => {
    if (!pantau) return;
    api.get("/api/peringatan", { status: "baru", limit: 1 })
      .then((r) => setAktif(Object.values(r.aktif || {}).reduce((a, b) => a + b, 0))).catch(() => {});
  }, [pantau]);
  useEffect(() => { muatUlang(); }, [muatUlang]);
  useReconnect(() => { muatUlang(); setVersi((v) => v + 1); });

  useSocketEvent("peringatan:baru", (p) => {
    if (!pantau) return;
    setAktif((n) => n + 1);
    setVersi((v) => v + 1);
    toast.info(`Peringatan baru: ${p.pesan}`);
  });
  useSocketEvent("peringatan:selesai", () => { if (pantau) { muatUlang(); setVersi((v) => v + 1); } });

  return <Ctx.Provider value={{ aktif: pantau ? aktif : 0, versi, muatUlang }}>{children}</Ctx.Provider>;
}

export const usePeringatan = () => useContext(Ctx);
