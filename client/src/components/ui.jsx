import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Loader2, Search, X, Inbox } from "lucide-react";

const cx = (...c) => c.filter(Boolean).join(" ");

/* ---------- Tombol ---------- */
const VARIANT = {
  primary: "bg-blue-700 text-white hover:bg-blue-800 disabled:bg-blue-300",
  secondary: "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:text-slate-400",
  danger: "bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300",
  ghost: "text-slate-600 hover:bg-slate-100",
};
export function Button({ variant = "primary", size = "md", loading, icon: Icon, children, className, ...p }) {
  const sz = size === "lg" ? "h-12 px-5 text-base" : size === "sm" ? "h-8 px-3 text-sm" : "h-10 px-4 text-sm";
  return (
    <button {...p} disabled={p.disabled || loading}
      className={cx("inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed", sz, VARIANT[variant], className)}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : Icon && <Icon className="h-4 w-4" aria-hidden />}
      {children}
    </button>
  );
}

/* ---------- Kolom isian ---------- */
export function Field({ label, error, hint, required, children, id }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-slate-700">
          {label} {required && <span className="text-red-600" aria-hidden>*</span>}
        </label>
      )}
      {children}
      {error ? <p className="text-sm text-red-600" role="alert">{error}</p> : hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

const inputCls = (err) => cx(
  "block w-full rounded-lg border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2",
  err ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-300 focus:border-blue-600 focus:ring-blue-100"
);

export function Input({ label, error, hint, required, className, ...p }) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} required={required} id={id}>
      <input id={id} aria-invalid={!!error} {...p} className={cx(inputCls(error), "h-10", className)} />
    </Field>
  );
}

export function Select({ label, error, hint, required, children, className, ...p }) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} required={required} id={id}>
      <select id={id} aria-invalid={!!error} {...p} className={cx(inputCls(error), "h-10 pr-8", className)}>{children}</select>
    </Field>
  );
}

/* ---------- Pencarian ---------- */
export function SearchInput({ value, onChange, placeholder = "Cari…", className }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  useEffect(() => {
    const t = setTimeout(() => v !== value && onChange(v), 350);
    return () => clearTimeout(t);
  }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={cx("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <input type="search" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className={cx(inputCls(), "h-10 pl-9 pr-8")} />
      {v && (
        <button type="button" onClick={() => { setV(""); onChange(""); }} aria-label="Hapus pencarian"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, title, description, onClose, children, footer, size = "md" }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    setTimeout(() => ref.current?.querySelector("input,select,textarea,button:not([data-close])")?.focus(), 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  const w = size === "sm" ? "sm:max-w-md" : size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg";
  return createPortal(
    <div className="no-print masuk-tirai fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="modal-title"
        className={cx("masuk-dialog flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl", w)}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-slate-900">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
          </div>
          <button data-close onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Tutup">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-5 py-3 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({ open, title, message, confirmText = "Ya, lanjutkan", danger, loading, onConfirm, onClose }) {
  return (
    <Modal open={open} title={title} onClose={onClose} size="sm"
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={loading}>Batal</Button>
        <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>{confirmText}</Button>
      </>}>
      <p className="text-sm text-slate-600">{message}</p>
    </Modal>
  );
}

/* ---------- Lain-lain ---------- */
export function Badge({ tone = "slate", children }) {
  const t = {
    slate: "bg-slate-100 text-slate-700", blue: "bg-blue-50 text-blue-700 ring-blue-200", green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-800", red: "bg-red-50 text-red-700", violet: "bg-violet-50 text-violet-700",
  }[tone];
  return <span className={cx("inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", t)}>{children}</span>;
}

export function Spinner({ label = "Memuat…" }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500" role="status">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {label}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, message, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 rounded-full bg-slate-100 p-3"><Icon className="h-6 w-6 text-slate-400" aria-hidden /></div>
      <p className="font-medium text-slate-800">{title}</p>
      {message && <p className="mt-1 max-w-sm text-sm text-slate-500">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Pagination({ meta, onPage }) {
  if (!meta || meta.total === 0) return null;
  const from = (meta.page - 1) * meta.limit + 1;
  const to = Math.min(meta.total, meta.page * meta.limit);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
      <span>Menampilkan {from}–{to} dari {meta.total}</span>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} aria-label="Halaman sebelumnya"><ChevronLeft className="h-4 w-4" /></Button>
        <span className="px-2">{meta.page} / {meta.pages}</span>
        <Button variant="ghost" size="sm" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)} aria-label="Halaman berikutnya"><ChevronRight className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children }) {
  return <div className={cx("rounded-xl border border-slate-200 bg-white shadow-sm", className)}>{children}</div>;
}

/**
 * Tabel data yang berubah menjadi daftar kartu pada layar kecil.
 * Perubahan mengikuti lebar wadah, bukan lebar layar, sehingga tabel tidak pernah terpotong.
 * columns: [{ key, header, render(row), className, mobile: false }]; lebar: tabel dengan banyak kolom
 */
export function DataTable({ columns, rows, rowKey, mobileTitle, mobileSubtitle, actions, selectable, selected, onSelect, onRowClick, rowClass, lebar = false }) {
  const allSel = selectable && rows.length > 0 && rows.every((r) => selected.has(rowKey(r)));
  const toggleAll = () => onSelect(allSel ? new Set([...selected].filter((k) => !rows.some((r) => rowKey(r) === k))) : new Set([...selected, ...rows.map(rowKey)]));
  const toggle = (k) => { const s = new Set(selected); s.has(k) ? s.delete(k) : s.add(k); onSelect(s); };
  const sel = lebar ? "px-2.5 first:pl-4 last:pr-4" : "px-4";
  return (
    <div className="@container">
      {/* wadah lebar */}
      <div className={cx("hidden overflow-x-auto", lebar ? "@min-[58.5rem]:block" : "@min-[42rem]:block")}>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {selectable && (
                <th className="w-10 px-4 py-3"><input type="checkbox" checked={allSel} onChange={toggleAll} aria-label="Pilih semua di halaman ini" className="h-4 w-4 rounded border-slate-300" /></th>
              )}
              {columns.map((c) => <th key={c.key} className={cx(sel, "py-3 font-semibold", c.className)}>{c.header}</th>)}
              {actions && <th className={cx(sel, "py-3 text-right font-semibold")}>Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={rowKey(r)} onClick={onRowClick && ((e) => !e.target.closest("button,a,input") && onRowClick(r))}
                className={cx("hover:bg-slate-50/70", onRowClick && "cursor-pointer", rowClass?.(r))}>
                {selectable && (
                  <td className="px-4 py-3"><input type="checkbox" checked={selected.has(rowKey(r))} onChange={() => toggle(rowKey(r))} aria-label="Pilih baris" className="h-4 w-4 rounded border-slate-300" /></td>
                )}
                {columns.map((c) => <td key={c.key} className={cx(sel, "py-3 text-slate-700", c.className)}>{c.render ? c.render(r) : r[c.key]}</td>)}
                {actions && <td className={cx(sel, "whitespace-nowrap py-2 text-right")}>{actions(r)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* wadah sempit */}
      <ul className={cx("divide-y divide-slate-100", lebar ? "@min-[58.5rem]:hidden" : "@min-[42rem]:hidden")}>
        {rows.map((r) => (
          <li key={rowKey(r)} onClick={onRowClick && ((e) => !e.target.closest("button,a,input") && onRowClick(r))}
            className={cx("flex items-start gap-3 px-4 py-3", onRowClick && "cursor-pointer active:bg-slate-50", rowClass?.(r))}>
            {selectable && <input type="checkbox" checked={selected.has(rowKey(r))} onChange={() => toggle(rowKey(r))} aria-label="Pilih" className="mt-1 h-5 w-5 rounded border-slate-300" />}
            <div className="min-w-0 flex-1">
              <div className="font-medium text-slate-900">{mobileTitle(r)}</div>
              {mobileSubtitle && <div className="mt-0.5 text-sm text-slate-500">{mobileSubtitle(r)}</div>}
            </div>
            {actions && <div className="flex shrink-0 gap-1">{actions(r)}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function IconButton({ icon: Icon, label, onClick, tone = "slate", disabled }) {
  const t = tone === "red" ? "text-red-600 hover:bg-red-50" : "text-slate-600 hover:bg-slate-100";
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label}
      className={cx("inline-flex h-9 w-9 items-center justify-center rounded-lg disabled:opacity-30", t)}>
      <Icon className="h-4 w-4" aria-hidden />
    </button>
  );
}
