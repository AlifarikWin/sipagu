import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

const ToastCtx = createContext(null);
let seq = 0;

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const remove = useCallback((id) => setItems((s) => s.filter((t) => t.id !== id)), []);
  const show = useCallback((type, message) => {
    const id = ++seq;
    setItems((s) => [...s.slice(-3), { id, type, message }]);
    setTimeout(() => remove(id), type === "error" ? 6000 : 3500);
  }, [remove]);
  const api = {
    success: (m) => show("success", m),
    error: (m) => show("error", m),
    info: (m) => show("info", m),
  };
  const icon = { success: CheckCircle2, error: AlertTriangle, info: Info };
  const tone = {
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
    error: "border-red-200 bg-red-50 text-red-900",
    info: "border-blue-200 bg-blue-50 text-blue-900",
  };
  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="no-print pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-3 sm:items-end sm:right-4 sm:left-auto" aria-live="polite">
        {items.map((t) => {
          const Icon = icon[t.type];
          return (
            <div key={t.id} role={t.type === "error" ? "alert" : "status"}
              className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${tone[t.type]}`}>
              <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <p className="flex-1 text-sm leading-snug">{t.message}</p>
              <button onClick={() => remove(t.id)} className="rounded p-0.5 opacity-60 hover:opacity-100" aria-label="Tutup pemberitahuan">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
