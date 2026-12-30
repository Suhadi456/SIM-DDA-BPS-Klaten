-- =============================================================================
-- SKEMA DATABASE SUPABASE — SIM-DDA KLATEN
-- Sistem Evaluasi & Komparasi Data Daerah Dalam Angka
-- Bagian IPDS — Badan Pusat Statistik (BPS) Kabupaten Klaten
-- =============================================================================
-- CARA PENGGUNAAN:
-- 1. Jalankan seluruh skrip ini di Supabase SQL Editor.
-- 2. Lanjutkan dengan menjalankan file supabase/seed.sql untuk data contoh.
-- 3. Di Supabase Dashboard -> Authentication -> Providers -> Email:
--    NONAKTIFKAN "Allow new users to sign up" agar hanya akun Admin IPDS
--    yang dibuat manual oleh administrator yang bisa masuk ke /admin.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABEL dda_years (Tahun Publikasi DDA Fleksibel: 2025, 2026, 2027, dst.)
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
-- 2. TABEL opd_agencies (Daftar Dinas/OPD & Kode Akses Pola B)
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

CREATE INDEX IF NOT EXISTS idx_opd_agencies_access_code
  ON public.opd_agencies (access_code)
  WHERE is_active = TRUE;

-- -----------------------------------------------------------------------------
-- 3. TABEL dda_tables (Master Daftar Tabel DDA per Tahun Bab 1–13 + Status FGD)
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
-- 4. TABEL table_submissions (File Excel Unggahan & Data Ter-parse JSONB)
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
-- 5. TRIGGER OTOMATIS UPDATED_AT (SECURITY INVOKER + SEARCH_PATH AMAN)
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

-- -----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) KETAT — POLA B
-- -----------------------------------------------------------------------------
-- Prinsip Keamanan:
-- - Peran `anon` (publik/browser tanpa login) TIDAK memiliki akses baca/tulis
--   langsung ke tabel mana pun.
-- - Portal Dinas (/upload) memvalidasi `access_code` dan menyimpan data hanya
--   melalui Next.js API Route server menggunakan SUPABASE_SERVICE_ROLE_KEY.
-- - Peran `authenticated` (Admin IPDS yang login via Supabase Auth) memiliki
--   akses penuh untuk monitoring, komparasi YoY, kelola tahun & kode dinas.
-- -----------------------------------------------------------------------------

ALTER TABLE public.dda_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opd_agencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dda_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.table_submissions ENABLE ROW LEVEL SECURITY;

-- Cabut seluruh izin dari peran anon
REVOKE ALL ON public.dda_years FROM anon;
REVOKE ALL ON public.opd_agencies FROM anon;
REVOKE ALL ON public.dda_tables FROM anon;
REVOKE ALL ON public.table_submissions FROM anon;

-- Beri izin Data API ke peran authenticated (tetap disaring oleh RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dda_years TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.opd_agencies TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dda_tables TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.table_submissions TO authenticated;

-- Kebijakan RLS untuk dda_years
DROP POLICY IF EXISTS dda_years_admin_select ON public.dda_years;
CREATE POLICY dda_years_admin_select ON public.dda_years
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS dda_years_admin_insert ON public.dda_years;
CREATE POLICY dda_years_admin_insert ON public.dda_years
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS dda_years_admin_update ON public.dda_years;
CREATE POLICY dda_years_admin_update ON public.dda_years
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL)
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS dda_years_admin_delete ON public.dda_years;
CREATE POLICY dda_years_admin_delete ON public.dda_years
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

-- Kebijakan RLS untuk opd_agencies
DROP POLICY IF EXISTS opd_agencies_admin_select ON public.opd_agencies;
CREATE POLICY opd_agencies_admin_select ON public.opd_agencies
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS opd_agencies_admin_insert ON public.opd_agencies;
CREATE POLICY opd_agencies_admin_insert ON public.opd_agencies
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS opd_agencies_admin_update ON public.opd_agencies;
CREATE POLICY opd_agencies_admin_update ON public.opd_agencies
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL)
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS opd_agencies_admin_delete ON public.opd_agencies;
CREATE POLICY opd_agencies_admin_delete ON public.opd_agencies
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

-- Kebijakan RLS untuk dda_tables
DROP POLICY IF EXISTS dda_tables_admin_select ON public.dda_tables;
CREATE POLICY dda_tables_admin_select ON public.dda_tables
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS dda_tables_admin_insert ON public.dda_tables;
CREATE POLICY dda_tables_admin_insert ON public.dda_tables
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS dda_tables_admin_update ON public.dda_tables;
CREATE POLICY dda_tables_admin_update ON public.dda_tables
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL)
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS dda_tables_admin_delete ON public.dda_tables;
CREATE POLICY dda_tables_admin_delete ON public.dda_tables
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

-- Kebijakan RLS untuk table_submissions
DROP POLICY IF EXISTS table_submissions_admin_select ON public.table_submissions;
CREATE POLICY table_submissions_admin_select ON public.table_submissions
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS table_submissions_admin_insert ON public.table_submissions;
CREATE POLICY table_submissions_admin_insert ON public.table_submissions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS table_submissions_admin_update ON public.table_submissions;
CREATE POLICY table_submissions_admin_update ON public.table_submissions
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL)
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS table_submissions_admin_delete ON public.table_submissions;
CREATE POLICY table_submissions_admin_delete ON public.table_submissions
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

-- -----------------------------------------------------------------------------
-- 7. SUPABASE STORAGE BUCKET PRIVATE: dda-uploads
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dda-uploads',
  'dda-uploads',
  FALSE,
  15728640, -- 15 MB
  ARRAY[
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/csv',
    'application/octet-stream'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- Kebijakan Storage untuk Admin terautentikasi (SELECT + INSERT + UPDATE + DELETE agar upsert berfungsi)
DROP POLICY IF EXISTS dda_uploads_admin_select ON storage.objects;
CREATE POLICY dda_uploads_admin_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'dda-uploads' AND (SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS dda_uploads_admin_insert ON storage.objects;
CREATE POLICY dda_uploads_admin_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'dda-uploads' AND (SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS dda_uploads_admin_update ON storage.objects;
CREATE POLICY dda_uploads_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'dda-uploads' AND (SELECT auth.uid()) IS NOT NULL)
  WITH CHECK (bucket_id = 'dda-uploads' AND (SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS dda_uploads_admin_delete ON storage.objects;
CREATE POLICY dda_uploads_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'dda-uploads' AND (SELECT auth.uid()) IS NOT NULL);
