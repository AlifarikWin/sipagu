import { useEffect, useRef } from "react";
import { onStatus } from "./socket";

/** Memanggil fn setiap kali koneksi WebSocket pulih setelah terputus (KNF-07: event terlewat dimuat ulang). */
export function useReconnect(fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    let pernahPutus = false;
    return onStatus((s) => {
      if (s !== "terhubung") { pernahPutus = true; return; }
      if (pernahPutus) ref.current();
    });
  }, []);
}
