import { io } from "socket.io-client";

let socket = null;
const listeners = new Set();
let status = "terputus";

function setStatus(s) {
  status = s;
  listeners.forEach((fn) => fn(s));
}

/** Koneksi WebSocket tunggal untuk seluruh aplikasi (dipakai untuk penyiaran event). */
export function connectSocket() {
  if (socket) return socket;
  socket = io({ withCredentials: true, reconnection: true });
  setStatus("menyambung");
  socket.on("connect", () => setStatus("terhubung"));
  socket.on("disconnect", () => setStatus("menyambung"));
  socket.on("connect_error", () => setStatus("menyambung"));
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
  setStatus("terputus");
}

export const getSocket = () => socket;
export function onStatus(fn) {
  listeners.add(fn);
  fn(status);
  return () => listeners.delete(fn);
}

/** Mendaftarkan penangan event; mengembalikan fungsi pelepas. Aman dipanggil sebelum socket tersambung. */
export function onEvent(event, fn) {
  let s = socket;
  const attach = () => { s = socket; s?.on(event, fn); };
  attach();
  const unsub = onStatus(() => { if (socket && socket !== s) { s?.off(event, fn); attach(); } });
  return () => { s?.off(event, fn); unsub(); };
}
