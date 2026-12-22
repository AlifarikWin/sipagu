import { useState } from "react";

/** Status formulir sederhana dengan pesan kesalahan per kolom dari server. */
export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const bind = (name) => ({
    value: values[name] ?? "",
    error: errors[name],
    onChange: (e) => {
      setValues((v) => ({ ...v, [name]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
      if (errors[name]) setErrors((x) => ({ ...x, [name]: undefined }));
    },
  });
  const run = async (fn) => {
    setBusy(true);
    try { return await fn(values); }
    catch (e) { setErrors(e.fields || {}); throw e; }
    finally { setBusy(false); }
  };
  return { values, setValues, errors, setErrors, busy, bind, run, reset: (v = initial) => { setValues(v); setErrors({}); } };
}
