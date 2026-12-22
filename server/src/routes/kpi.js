const express = require("express");
const kpi = require("../lib/kpi");
const { periode } = require("../lib/util");

const router = express.Router();

/** Nilai keempat indikator kinerja (Tabel 2.11) untuk periode ?dari=&sampai= (bawaan hari ini). */
router.get("/", async (req, res, next) => {
  try {
    const p = periode(req.query);
    res.json({ data: { periode: { dari: p.teksDari, sampai: p.teksSampai, hari: p.hari }, ...(await kpi.hitung(p.dari, p.sampai)) } });
  } catch (e) { next(e); }
});

module.exports = router;
