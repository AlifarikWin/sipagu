-- SIPAGU - skema basis data (sesuai Tabel 2.3 sampai Tabel 2.10 pada laporan akhir)
-- Kompatibel dengan MySQL 8 dan MariaDB 10.6+ (XAMPP)

CREATE TABLE IF NOT EXISTS pengguna (
  id_pengguna   INT AUTO_INCREMENT PRIMARY KEY,
  nama          VARCHAR(100) NOT NULL,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  peran         ENUM('operator','supervisor','manajer') NOT NULL,
  status_aktif  BOOLEAN NOT NULL DEFAULT TRUE,
  dibuat_pada   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kategori (
  id_kategori   INT AUTO_INCREMENT PRIMARY KEY,
  nama_kategori VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS barang (
  id_barang    INT AUTO_INCREMENT PRIMARY KEY,
  kode_barcode VARCHAR(50)  NOT NULL UNIQUE,
  nama_barang  VARCHAR(100) NOT NULL,
  id_kategori  INT NOT NULL,
  satuan       VARCHAR(20)  NOT NULL,
  stok_minimum INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_barang_kategori FOREIGN KEY (id_kategori) REFERENCES kategori(id_kategori)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_barang_stokmin CHECK (stok_minimum >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lokasi (
  id_lokasi   INT AUTO_INCREMENT PRIMARY KEY,
  kode_lokasi VARCHAR(20) NOT NULL UNIQUE,
  zona        VARCHAR(20) NOT NULL,
  rak         VARCHAR(20) NOT NULL,
  kapasitas   INT NOT NULL DEFAULT 0,
  CONSTRAINT ck_lokasi_kapasitas CHECK (kapasitas >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stok (
  id_stok         INT AUTO_INCREMENT PRIMARY KEY,
  id_barang       INT NOT NULL,
  id_lokasi       INT NOT NULL,
  jumlah          INT NOT NULL DEFAULT 0,
  diperbarui_pada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_stok UNIQUE (id_barang, id_lokasi),
  CONSTRAINT fk_stok_barang FOREIGN KEY (id_barang) REFERENCES barang(id_barang) ON DELETE RESTRICT,
  CONSTRAINT fk_stok_lokasi FOREIGN KEY (id_lokasi) REFERENCES lokasi(id_lokasi) ON DELETE RESTRICT,
  CONSTRAINT ck_stok_jumlah CHECK (jumlah >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dokumen (
  id_dokumen     INT AUTO_INCREMENT PRIMARY KEY,
  no_dokumen     VARCHAR(30)  NOT NULL UNIQUE,
  jenis          ENUM('penerimaan','pengiriman') NOT NULL,
  mitra          VARCHAR(100) NOT NULL,
  status         ENUM('draf','diproses','selesai','terverifikasi') NOT NULL DEFAULT 'draf',
  id_pengguna    INT NOT NULL,
  id_verifikator INT NULL,
  tanggal        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dokumen_pembuat FOREIGN KEY (id_pengguna) REFERENCES pengguna(id_pengguna),
  CONSTRAINT fk_dokumen_verifikator FOREIGN KEY (id_verifikator) REFERENCES pengguna(id_pengguna)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS aktivitas (
  id_aktivitas     BIGINT AUTO_INCREMENT PRIMARY KEY,
  id_dokumen       INT NULL,
  id_barang        INT NOT NULL,
  id_lokasi_asal   INT NULL,
  id_lokasi_tujuan INT NULL,
  jenis_aktivitas  ENUM('penerimaan','penempatan','pengambilan','pengiriman','mutasi','opname','penyesuaian') NOT NULL,
  jumlah           INT NOT NULL,
  jumlah_sistem    INT NULL,
  id_aktivitas_ref BIGINT NULL,
  id_pengguna      INT NOT NULL,
  waktu            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_akt_dokumen FOREIGN KEY (id_dokumen) REFERENCES dokumen(id_dokumen),
  CONSTRAINT fk_akt_barang FOREIGN KEY (id_barang) REFERENCES barang(id_barang),
  CONSTRAINT fk_akt_asal FOREIGN KEY (id_lokasi_asal) REFERENCES lokasi(id_lokasi),
  CONSTRAINT fk_akt_tujuan FOREIGN KEY (id_lokasi_tujuan) REFERENCES lokasi(id_lokasi),
  CONSTRAINT fk_akt_ref FOREIGN KEY (id_aktivitas_ref) REFERENCES aktivitas(id_aktivitas),
  CONSTRAINT fk_akt_pengguna FOREIGN KEY (id_pengguna) REFERENCES pengguna(id_pengguna),
  CONSTRAINT ck_akt_jumlah CHECK (jumlah >= 0),
  INDEX ix_akt_waktu (waktu),
  INDEX ix_akt_jenis_waktu (jenis_aktivitas, waktu),
  INDEX ix_akt_barang_waktu (id_barang, waktu)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS peringatan (
  id_peringatan  INT AUTO_INCREMENT PRIMARY KEY,
  jenis          ENUM('stok_minimum','penempatan_terlambat','selisih_opname') NOT NULL,
  pesan          VARCHAR(255) NOT NULL,
  id_barang      INT NULL,
  id_dokumen     INT NULL,
  id_aktivitas   BIGINT NULL,
  tingkat        ENUM('info','sedang','tinggi') NOT NULL DEFAULT 'sedang',
  status         ENUM('baru','selesai') NOT NULL DEFAULT 'baru',
  ditangani_oleh INT NULL,
  catatan        VARCHAR(255) NULL,
  ditangani_pada DATETIME NULL,
  dibuat_pada    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_per_barang FOREIGN KEY (id_barang) REFERENCES barang(id_barang),
  CONSTRAINT fk_per_dokumen FOREIGN KEY (id_dokumen) REFERENCES dokumen(id_dokumen),
  CONSTRAINT fk_per_aktivitas FOREIGN KEY (id_aktivitas) REFERENCES aktivitas(id_aktivitas),
  CONSTRAINT fk_per_penangan FOREIGN KEY (ditangani_oleh) REFERENCES pengguna(id_pengguna),
  INDEX ix_per_status (status, dibuat_pada)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
