-- =============================================================================
-- SKEMA DATABASE NEON POSTGRESQL — SIM-DDA KLATEN
-- Sistem Evaluasi & Komparasi Data Daerah Dalam Angka
-- Bagian IPDS — Badan Pusat Statistik (BPS) Kabupaten Klaten
-- =============================================================================
-- CARA PENGGUNAAN:
-- 1. Buka Neon Console -> SQL Editor pada project sim-dda-klaten.
-- 2. Salin dan jalankan seluruh isi file ini (db/schema.sql).
-- 3. (Opsional untuk uji coba awal) Jalankan isi file db/seed.sql.
-- 4. Isi DATABASE_URL, AUTH_SECRET, ADMIN_EMAIL, dan ADMIN_PASSWORD di Vercel
--    atau .env.local.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABEL admin_users (Opsional — untuk menambah lebih dari 1 akun Admin IPDS)
--    Catatan: Akun utama juga dapat langsung dikonfigurasi via ENV
--    ADMIN_EMAIL & ADMIN_PASSWORD di Vercel / .env.local.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT 'Admin IPDS',
  password_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. TABEL dda_years (Tahun Publikasi DDA Fleksibel: 2025, 2026, 2027, dst.)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dda_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year INT NOT NULL UNIQUE CHECK (year BETWEEN 2000 AND 2100),
  label TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pastikan maksimal 1 tahun aktif pada satu waktu
CREATE UNIQUE INDEX IF NOT EXISTS idx_dda_years_single_active
  ON public.dda_years (is_active)
  WHERE is_active = TRUE;

-- -----------------------------------------------------------------------------
-- 3. TABEL opd_agencies (Daftar Dinas/OPD & Kode Akses Pola B)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.opd_agencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  access_code TEXT NOT NULL UNIQUE,
  pic_name TEXT NOT NULL DEFAULT '',
  pic_whatsapp TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_opd_agencies_access_code_upper
  ON public.opd_agencies (UPPER(access_code))
  WHERE is_active = TRUE;

-- -----------------------------------------------------------------------------
-- 4. TABEL dda_tables (Master Daftar Tabel DDA per Tahun Bab 1–13 + Status FGD)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dda_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year_id UUID NOT NULL REFERENCES public.dda_years(id) ON DELETE CASCADE,
  opd_id UUID NOT NULL REFERENCES public.opd_agencies(id) ON DELETE RESTRICT,
  no_tabel TEXT NOT NULL,
  bab INT NOT NULL CHECK (bab BETWEEN 1 AND 13),
  judul TEXT NOT NULL,
  is_wajib BOOLEAN NOT NULL DEFAULT FALSE,
  sifat TEXT NOT NULL DEFAULT 'Desentralisasi'
    CHECK (sifat IN ('Sentralisasi', 'Desentralisasi', 'Interoperabilitas')),
  status_indesign TEXT NOT NULL DEFAULT 'Belum Dientri'
    CHECK (status_indesign IN ('Sudah Dientri', 'Belum Dientri')),
  status_simdasi TEXT NOT NULL DEFAULT 'Belum Dientri'
    CHECK (status_simdasi IN ('Sudah Dientri', 'Belum Dientri', 'Tidak Perlu')),
  pj_cek_data TEXT NOT NULL DEFAULT '',
  hasil_pengecekan TEXT NOT NULL DEFAULT '',
  hasil_desk_fgd TEXT NOT NULL DEFAULT '',
  keterangan TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT dda_tables_year_no_tabel_unique UNIQUE (year_id, no_tabel)
);

-- Indeks wajib pada kolom Foreign Key & query filter monitoring
CREATE INDEX IF NOT EXISTS idx_dda_tables_year_id ON public.dda_tables (year_id);
CREATE INDEX IF NOT EXISTS idx_dda_tables_opd_id ON public.dda_tables (opd_id);
CREATE INDEX IF NOT EXISTS idx_dda_tables_year_bab ON public.dda_tables (year_id, bab);
CREATE INDEX IF NOT EXISTS idx_dda_tables_no_tabel ON public.dda_tables (no_tabel);

-- -----------------------------------------------------------------------------
-- 5. TABEL table_submissions (Metadata Unggahan & Data Ter-parse JSONB)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.table_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dda_table_id UUID NOT NULL REFERENCES public.dda_tables(id) ON DELETE CASCADE,
  year_id UUID NOT NULL REFERENCES public.dda_years(id) ON DELETE CASCADE,
  opd_id UUID NOT NULL REFERENCES public.opd_agencies(id) ON DELETE RESTRICT,
  pic_name TEXT NOT NULL DEFAULT '',
  pic_whatsapp TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL,
  sheet_name TEXT NOT NULL DEFAULT '',
  storage_path TEXT NOT NULL DEFAULT '',
  row_key_column TEXT NOT NULL DEFAULT '',
  parsed_headers JSONB NOT NULL DEFAULT '[]'::jsonb,
  parsed_rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active_version BOOLEAN NOT NULL DEFAULT TRUE,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indeks wajib pada seluruh kolom Foreign Key & versi aktif
CREATE INDEX IF NOT EXISTS idx_table_submissions_dda_table_id
  ON public.table_submissions (dda_table_id);
CREATE INDEX IF NOT EXISTS idx_table_submissions_year_id
  ON public.table_submissions (year_id);
CREATE INDEX IF NOT EXISTS idx_table_submissions_opd_id
  ON public.table_submissions (opd_id);
CREATE INDEX IF NOT EXISTS idx_table_submissions_active_table
  ON public.table_submissions (dda_table_id, uploaded_at DESC)
  WHERE is_active_version = TRUE;

-- -----------------------------------------------------------------------------
-- 6. TABEL submission_files (Berkas Fisik Excel/CSV Terpisah agar Query Ringan)
--    Dipisah dari table_submissions supaya Monitoring & YoY tidak memuat byte
--    file; baru dibaca berdasarkan PK ketika tombol Unduh diklik.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.submission_files (
  submission_id UUID PRIMARY KEY REFERENCES public.table_submissions(id) ON DELETE CASCADE,
  mime_type TEXT NOT NULL DEFAULT 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  file_size INT NOT NULL CHECK (file_size >= 0),
  file_bytes BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 7. TRIGGER OTOMATIS UPDATED_AT (SECURITY INVOKER + SEARCH_PATH AMAN)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_dda_tables_updated_at ON public.dda_tables;
CREATE TRIGGER trg_dda_tables_updated_at
  BEFORE UPDATE ON public.dda_tables
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
