class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
const notFound = (what) => new AppError(404, `${what} tidak ditemukan.`);
const badRequest = (msg, details) => new AppError(400, msg, details);
const conflict = (msg) => new AppError(409, msg);
const forbidden = (msg = "Anda tidak memiliki akses untuk tindakan ini.") => new AppError(403, msg);

module.exports = { AppError, notFound, badRequest, conflict, forbidden };
