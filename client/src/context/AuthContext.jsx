import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { connectSocket, disconnectSocket } from "../lib/socket";
import { useToast } from "./ToastContext";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    api.get("/api/auth/me")
      .then((r) => { setUser(r.user); connectSocket(); })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onExpired = () => {
      setUser((u) => {
        if (u) toast.info("Sesi Anda telah berakhir. Silakan masuk kembali.");
        return null;
      });
      disconnectSocket();
      navigate("/masuk", { replace: true });
    };
    window.addEventListener("sipagu:sesi-berakhir", onExpired);
    return () => window.removeEventListener("sipagu:sesi-berakhir", onExpired);
  }, [navigate, toast]);

  const login = useCallback(async (username, password) => {
    const r = await api.post("/api/auth/login", { username, password });
    setUser(r.user);
    connectSocket();
    return r.user;
  }, []);

  const logout = useCallback(async () => {
    await api.post("/api/auth/logout").catch(() => {});
    disconnectSocket();
    setUser(null);
    navigate("/masuk", { replace: true });
  }, [navigate]);

  return <AuthCtx.Provider value={{ user, loading, login, logout }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
