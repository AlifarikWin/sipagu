const { Server } = require("socket.io");
const cookie = require("cookie");
const config = require("./config");
const { loadUser } = require("./middleware/auth");

let io = null;

/** Server WebSocket (Socket.IO). Hanya pengguna yang sudah login yang dapat terhubung. */
function initSocket(httpServer) {
  io = new Server(httpServer, { serveClient: false });
  io.use(async (socket, next) => {
    try {
      const token = cookie.parse(socket.handshake.headers.cookie || "")[config.cookieName];
      const user = token && (await loadUser(token).catch(() => null));
      if (!user) return next(new Error("unauthorized"));
      socket.data.user = user;
      next();
    } catch (e) { next(e); }
  });
  io.on("connection", (socket) => {
    const u = socket.data.user;
    socket.join(`peran:${u.peran}`);
    socket.join(`pengguna:${u.id}`);
    socket.emit("sistem:terhubung", { waktu: new Date().toISOString() });
  });
  return io;
}

/** Menyiarkan event ke ruang tertentu (dipakai mulai tahap pencatatan aktivitas). */
function broadcast(event, payload, rooms) {
  if (!io) return;
  if (rooms?.length) rooms.reduce((acc, r) => acc.to(r), io).emit(event, payload);
  else io.emit(event, payload);
}

module.exports = { initSocket, broadcast };
