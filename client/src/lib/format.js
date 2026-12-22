export const angka = (n) => new Intl.NumberFormat("id-ID").format(Number(n || 0));
export const tanggal = (d) =>
  d ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d)) : "–";
export const PERAN_LABEL = { supervisor: "Supervisor Gudang", manajer: "Manajer Operasional", operator: "Operator Gudang" };
export const sapaan = () => {
  const h = new Date().getHours();
  return h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam";
};
export const jam = (d) =>
  d ? new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(d)) : "–";
export const waktuLengkap = (d) =>
  d ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(d)) : "–";
export const hariIni = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export function relatif(d) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 10) return "baru saja";
  if (s < 60) return `${s} detik lalu`;
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return waktuLengkap(d);
}
