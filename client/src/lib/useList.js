import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

/** Memuat daftar dengan pencarian, filter, dan halaman. */
export function useList(url, initial = {}) {
  const [params, setParams] = useState({ q: "", page: 1, ...initial });
  const [state, setState] = useState({ rows: [], meta: null, extra: {}, loading: true, error: "" });
  const seq = useRef(0);

  const load = useCallback(async () => {
    const my = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const r = await api.get(url, params);
      if (my !== seq.current) return;
      if (r.meta && r.meta.page > r.meta.pages && r.meta.total > 0) return setParams((p) => ({ ...p, page: r.meta.pages }));
      const { data, meta, ...extra } = r;
      setState({ rows: data, meta, extra, loading: false, error: "" });
    } catch (e) {
      if (my === seq.current) setState((s) => ({ ...s, loading: false, error: e.message }));
    }
  }, [url, params]);

  useEffect(() => { load(); }, [load]);

  const set = (patch) => setParams((p) => ({ ...p, page: 1, ...patch }));
  return { ...state.extra, ...state, params, set, setPage: (page) => setParams((p) => ({ ...p, page })), reload: load };
}
