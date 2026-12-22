const express = require("express");
const laporan = require("../lib/laporan");
const { periode } = require("../lib/util");
const { badRequest } = require("../lib/errors");

const router = express.Router();
const JENIS = Object.keys(laporan.LABEL_JENIS);

/**
 * KF-14: laporan aktivitas periode tertentu.
 *   ?format=json  -> data untuk halaman Laporan
 *   ?format=pdf   -> berkas PDF
 *   ?format=xlsx  -> berkas Excel
 */
router.get("/", async (req, res, next) => {
  try {
    const p = periode(req.query);
    const jenis = req.query.jenis || "";
    if (jenis && !JENIS.includes(jenis)) throw badRequest("Jenis aktivitas tidak dikenal.");
    const format = req.query.format || "json";
    if (!["json", "pdf", "xlsx"].includes(format)) throw badRequest("Format laporan harus json, pdf, atau xlsx.");
    const L = await laporan.susun(p, jenis, { rincian: laporan.BATAS_RINCIAN[format] });
    const nama = `Laporan-SIPAGU_${p.teksDari}_sd_${p.teksSampai}${jenis ? `_${jenis}` : ""}`;
    if (format === "json") return res.json({ data: L });
    if (format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${nama}.pdf"`);
      return laporan.pdf(L, req.user).pipe(res);
    }
    const buf = await laporan.xlsx(L, req.user);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${nama}.xlsx"`);
    res.send(Buffer.from(buf));
  } catch (e) { next(e); }
});

module.exports = router;
