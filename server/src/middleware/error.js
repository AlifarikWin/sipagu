const { ZodError } = require("zod");
const { AppError } = require("../lib/errors");

// Pesan ramah untuk kode kesalahan MySQL yang umum
function mapMysql(err) {
  switch (err.code) {
    case "ER_DUP_ENTRY": return new AppError(409, "Data dengan kode atau nama tersebut sudah ada.");
    case "ER_ROW_IS_REFERENCED_2":
    case "ER_ROW_IS_REFERENCED": return new AppError(409, "Data tidak dapat dihapus karena masih digunakan oleh data lain.");
    case "ER_NO_REFERENCED_ROW_2":
    case "ER_NO_REFERENCED_ROW": return new AppError(400, "Data rujukan yang dipilih tidak ditemukan.");
    case "ECONNREFUSED":
    case "ER_ACCESS_DENIED_ERROR":
    case "ER_ACCESS_DENIED_NO_PASSWORD_ERROR":
    case "ER_BAD_DB_ERROR": return new AppError(503, "Basis data tidak dapat dihubungi. Pastikan MySQL berjalan dan pengaturan .env benar.");
    default: return null;
  }
}

function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    const fields = {};
    for (const i of err.issues) fields[i.path.join(".") || "_"] ??= i.message;
    return res.status(400).json({ message: "Periksa kembali isian yang ditandai.", fields });
  }
  const mapped = err instanceof AppError ? err : mapMysql(err);
  if (mapped) return res.status(mapped.status).json({ message: mapped.message, ...(mapped.details ? { fields: mapped.details } : {}) });
  if (err.type === "entity.parse.failed") return res.status(400).json({ message: "Format data tidak valid." });
  console.error("[ERROR]", req.method, req.originalUrl, err);
  res.status(500).json({ message: "Terjadi kesalahan pada server. Silakan coba lagi." });
}

module.exports = { errorHandler };
