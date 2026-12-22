/**
 * Sertifikat HTTPS lokal. Kamera ponsel pada peramban hanya dapat diakses melalui HTTPS.
 * 1) Bila tersedia server/certs/cert.pem dan key.pem (misalnya dibuat dengan mkcert), berkas itu dipakai.
 * 2) Bila tidak, sertifikat self-signed dibuat otomatis untuk localhost dan alamat IP jaringan laptop.
 */
const fs = require("fs");
const path = require("path");
const selfsigned = require("selfsigned");

const DIR = path.join(__dirname, "..", "..", "certs");

async function loadTls(ips) {
  const cert = path.join(DIR, "cert.pem"), key = path.join(DIR, "key.pem");
  if (fs.existsSync(cert) && fs.existsSync(key)) return { cert: fs.readFileSync(cert), key: fs.readFileSync(key), sumber: "mkcert" };

  const meta = path.join(DIR, "auto.json"), aCert = path.join(DIR, "auto-cert.pem"), aKey = path.join(DIR, "auto-key.pem");
  const want = ["localhost", "127.0.0.1", ...ips].sort();
  try {
    const m = JSON.parse(fs.readFileSync(meta, "utf8"));
    if (JSON.stringify(m.alamat) === JSON.stringify(want) && new Date(m.berlaku) > new Date(Date.now() + 7 * 864e5))
      return { cert: fs.readFileSync(aCert), key: fs.readFileSync(aKey), sumber: "otomatis" };
  } catch { /* buat baru */ }

  const altNames = [{ type: 2, value: "localhost" }, { type: 7, ip: "127.0.0.1" }, ...ips.map((ip) => ({ type: 7, ip }))];
  const notAfter = new Date(Date.now() + 365 * 864e5);
  const pems = await selfsigned.generate([{ name: "commonName", value: "SIPAGU Lokal" }, { name: "organizationName", value: "SIPAGU" }], {
    keySize: 2048, notAfterDate: notAfter, days: 365, algorithm: "sha256",
    extensions: [{ name: "basicConstraints", cA: false }, { name: "subjectAltName", altNames }],
  });
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(aCert, pems.cert);
  fs.writeFileSync(aKey, pems.private);
  fs.writeFileSync(meta, JSON.stringify({ alamat: want, berlaku: notAfter.toISOString() }, null, 1));
  return { cert: pems.cert, key: pems.private, sumber: "otomatis" };
}

module.exports = { loadTls };
