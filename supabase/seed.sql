-- =============================================================================
-- SEED DATA CONTOH REALISTIS — SIM-DDA KLATEN
-- Jalankan setelah supabase/schema.sql di Supabase SQL Editor.
-- Skrip ini idempoten (aman dijalankan ulang tanpa duplikasi).
-- =============================================================================

-- 1. TAHUN DDA (2025 Arsip & 2026 Aktif)
INSERT INTO public.dda_years (id, year, label, is_active) VALUES
  ('11111111-1111-4111-8111-111111112025', 2025, 'Kabupaten Klaten Dalam Angka 2025', FALSE),
  ('11111111-1111-4111-8111-111111112026', 2026, 'Kabupaten Klaten Dalam Angka 2026', TRUE)
ON CONFLICT (year) DO NOTHING;

-- 2. DAFTAR 5 OPD CONTOH NYATA KABUPATEN KLATEN
INSERT INTO public.opd_agencies (id, name, slug, access_code, pic_name, pic_whatsapp, is_active) VALUES
  ('22222222-2222-4222-8222-222222220001', 'BPN Kabupaten Klaten', 'bpn-klaten', 'BPN26', 'Rudi Hartono, S.H.', '6281229001001', TRUE),
  ('22222222-2222-4222-8222-222222220002', 'Dinas PUPR Kabupaten Klaten', 'dinas-pupr', 'PUPR26', 'Agus Setiawan, S.T.', '6281229001002', TRUE),
  ('22222222-2222-4222-8222-222222220003', 'Dinas PMD Kabupaten Klaten', 'dinas-pmd', 'PMD26', 'Siti Rahmawati, S.Sos.', '6281229001003', TRUE),
  ('22222222-2222-4222-8222-222222220004', 'Sekretariat DPRD Kabupaten Klaten', 'setwan-dprd', 'DPRD26', 'Haryanto, S.H.', '6281229001004', TRUE),
  ('22222222-2222-4222-8222-222222220005', 'BPS Kabupaten Klaten', 'bps-klaten', 'BPS26', 'Tim IPDS BPS Klaten', '6281229001005', TRUE)
ON CONFLICT (slug) DO NOTHING;

-- 3. MASTER TABEL DDA 2025
INSERT INTO public.dda_tables (
  id, year_id, opd_id, no_tabel, bab, judul, is_wajib, sifat,
  status_indesign, status_simdasi, pj_cek_data, hasil_pengecekan, hasil_desk_fgd, keterangan
) VALUES
  ('33333333-3333-4333-8333-202500000001', '11111111-1111-4111-8111-111111112025', '22222222-2222-4222-8222-222222220002', '1.1.1', 1, 'Luas Daerah dan Jumlah Pulau Menurut Kecamatan di Kabupaten Klaten', TRUE, 'Desentralisasi', 'Sudah Dientri', 'Sudah Dientri', 'Aan', 'Sesuai SK Bupati', 'Final FGD 2025', 'Arsip final 2025'),
  ('33333333-3333-4333-8333-202500000002', '11111111-1111-4111-8111-111111112025', '22222222-2222-4222-8222-222222220002', '1.1.2', 1, 'Tinggi Wilayah dan Jarak ke Ibukota Kabupaten Menurut Kecamatan di Kabupaten Klaten', FALSE, 'Desentralisasi', 'Sudah Dientri', 'Tidak Perlu', 'Aan', 'Lengkap 26 kecamatan', 'Final FGD 2025', ''),
  ('33333333-3333-4333-8333-202500000003', '11111111-1111-4111-8111-111111112025', '22222222-2222-4222-8222-222222220002', '1.2.1', 1, 'Pengamatan Unsur Iklim dan Curah Hujan Menurut Bulan di Kabupaten Klaten', TRUE, 'Desentralisasi', 'Sudah Dientri', 'Tidak Perlu', 'Aan', 'Data curah hujan 12 bulan lengkap', 'Disetujui', ''),
  ('33333333-3333-4333-8333-202500000004', '11111111-1111-4111-8111-111111112025', '22222222-2222-4222-8222-222222220005', '1.1.3', 1, 'Jumlah Desa/Kelurahan Menurut Kecamatan dan Letak Geografi di Kabupaten Klaten', TRUE, 'Sentralisasi', 'Sudah Dientri', 'Sudah Dientri', 'Alfi', 'Sumber PODES/SIMDASI', 'Final', ''),
  ('33333333-3333-4333-8333-202500000005', '11111111-1111-4111-8111-111111112025', '22222222-2222-4222-8222-222222220003', '2.1.2', 2, 'Jumlah RT, RW, dan LPMK/LPMD Menurut Kecamatan di Kabupaten Klaten', FALSE, 'Desentralisasi', 'Sudah Dientri', 'Tidak Perlu', 'Aan', 'Lengkap setelah susulan Prambanan', 'Final FGD 2025', ''),
  ('33333333-3333-4333-8333-202500000006', '11111111-1111-4111-8111-111111112025', '22222222-2222-4222-8222-222222220004', '2.2.1', 2, 'Jumlah Anggota DPRD Menurut Partai Politik dan Jenis Kelamin di Kabupaten Klaten', FALSE, 'Desentralisasi', 'Sudah Dientri', 'Tidak Perlu', 'Evan', 'Sesuai SK KPU', 'Final FGD 2025', ''),
  ('33333333-3333-4333-8333-202500000007', '11111111-1111-4111-8111-111111112025', '22222222-2222-4222-8222-222222220004', '2.2.4', 2, 'Rapat dan Kunjungan DPRD Menurut Panitia di Kabupaten Klaten', FALSE, 'Desentralisasi', 'Sudah Dientri', 'Tidak Perlu', 'Evan', 'Sudah sesuai', 'Final', ''),
  ('33333333-3333-4333-8333-202500000008', '11111111-1111-4111-8111-111111112025', '22222222-2222-4222-8222-222222220001', '2.5.1', 2, 'Penerbitan Sertifikat Hak Atas Tanah Menurut Kecamatan di Kabupaten Klaten', FALSE, 'Desentralisasi', 'Sudah Dientri', 'Tidak Perlu', 'Alfi', 'Data penerbitan tahunan 2024', 'Disetujui FGD 2025', 'Angka penerbitan per tahun')
ON CONFLICT (year_id, no_tabel) DO NOTHING;

-- 4. MASTER TABEL DDA 2026 (AKTIF)
INSERT INTO public.dda_tables (
  id, year_id, opd_id, no_tabel, bab, judul, is_wajib, sifat,
  status_indesign, status_simdasi, pj_cek_data, hasil_pengecekan, hasil_desk_fgd, keterangan
) VALUES
  ('33333333-3333-4333-8333-202600000001', '11111111-1111-4111-8111-111111112026', '22222222-2222-4222-8222-222222220002', '1.1.1', 1, 'Luas Daerah dan Jumlah Pulau Menurut Kecamatan di Kabupaten Klaten', TRUE, 'Desentralisasi', 'Belum Dientri', 'Sudah Dientri', 'Aan', 'Menunggu konfirmasi batas desa terbaru', '', 'Prioritas Bab 1'),
  ('33333333-3333-4333-8333-202600000002', '11111111-1111-4111-8111-111111112026', '22222222-2222-4222-8222-222222220002', '1.1.2', 1, 'Tinggi Wilayah dan Jarak ke Ibukota Kabupaten Menurut Kecamatan di Kabupaten Klaten', FALSE, 'Desentralisasi', 'Belum Dientri', 'Tidak Perlu', 'Aan', 'Berkas 2026 belum masuk', '', ''),
  ('33333333-3333-4333-8333-202600000003', '11111111-1111-4111-8111-111111112026', '22222222-2222-4222-8222-222222220002', '1.2.1', 1, 'Pengamatan Unsur Iklim dan Curah Hujan Menurut Bulan di Kabupaten Klaten', TRUE, 'Desentralisasi', 'Sudah Dientri', 'Belum Dientri', 'Aan', 'Cek lonjakan curah hujan Februari & Oktober', 'Konfirmasi stasiun KBB saat FGD', 'Multi-sheet PUPR'),
  ('33333333-3333-4333-8333-202600000004', '11111111-1111-4111-8111-111111112026', '22222222-2222-4222-8222-222222220005', '1.1.3', 1, 'Jumlah Desa/Kelurahan Menurut Kecamatan dan Letak Geografi di Kabupaten Klaten', TRUE, 'Sentralisasi', 'Sudah Dientri', 'Sudah Dientri', 'Alfi', 'Sudah sinkron SIMDASI', 'Selesai', 'Dari SIMDASI'),
  ('33333333-3333-4333-8333-202600000005', '11111111-1111-4111-8111-111111112026', '22222222-2222-4222-8222-222222220003', '2.1.2', 2, 'Jumlah RT, RW, dan LPMK/LPMD Menurut Kecamatan di Kabupaten Klaten', FALSE, 'Desentralisasi', 'Sudah Dientri', 'Tidak Perlu', 'Aan', 'Cek Kecamatan Prambanan masih kosong', 'Revisi FGD', 'Revisi FGD'),
  ('33333333-3333-4333-8333-202600000006', '11111111-1111-4111-8111-111111112026', '22222222-2222-4222-8222-222222220004', '2.2.1', 2, 'Jumlah Anggota DPRD Menurut Partai Politik dan Jenis Kelamin di Kabupaten Klaten', FALSE, 'Desentralisasi', 'Sudah Dientri', 'Tidak Perlu', 'Evan', 'Angka 100% sama dengan 2025 (periode jabatan sama)', 'Dikonfirmasi tetap sama periode 2024–2029', ''),
  ('33333333-3333-4333-8333-202600000007', '11111111-1111-4111-8111-111111112026', '22222222-2222-4222-8222-222222220004', '2.2.4', 2, 'Rapat dan Kunjungan DPRD Menurut Panitia di Kabupaten Klaten', FALSE, 'Desentralisasi', 'Belum Dientri', 'Tidak Perlu', 'Evan', 'Kolom total belum dijumlah', '', ''),
  ('33333333-3333-4333-8333-202600000008', '11111111-1111-4111-8111-111111112026', '22222222-2222-4222-8222-222222220001', '2.5.1', 2, 'Penerbitan Sertifikat Hak Atas Tanah Menurut Kecamatan di Kabupaten Klaten', FALSE, 'Desentralisasi', 'Sudah Dientri', 'Tidak Perlu', 'Alfi', 'ANOMALI EKSTREM: diduga data kumulatif bukan tahunan!', 'Wajib klarifikasi BPN saat FGD', 'Perlu cek definisi kumulatif vs tahunan')
ON CONFLICT (year_id, no_tabel) DO NOTHING;

-- 5. SEED SUBMISSIONS NYATA UNTUK DEMO KOMPARASI YoY
-- A. Tabel 2.5.1 (BPN) Tahun 2025 vs 2026
--    Mendemonstrasikan pencocokan "Prambanan" <-> "01 Prambanan",
--    kolom dwibahasa "Hak Milik" <-> "Hak Milik/ Owns Right",
--    deteksi lonjakan ekstrem (>30%), serta data kosong (MISSING_DATA).
INSERT INTO public.table_submissions (
  id, dda_table_id, year_id, opd_id, pic_name, pic_whatsapp,
  file_name, sheet_name, storage_path, row_key_column,
  parsed_headers, parsed_rows, is_active_version, uploaded_at
) VALUES
(
  '44444444-4444-4444-8444-202500000251',
  '33333333-3333-4333-8333-202500000008',
  '11111111-1111-4111-8111-111111112025',
  '22222222-2222-4222-8222-222222220001',
  'Rudi Hartono, S.H.',
  '6281229001001',
  'BPN_Sertifikat_Tanah_2025.xlsx',
  'Tabel 2.5.1',
  'seed/2025/bpn-klaten/BPN_Sertifikat_Tanah_2025.xlsx',
  'Kecamatan',
  '["Kecamatan", "Hak Milik", "Hak Guna Bangunan", "Hak Pakai", "Total"]'::jsonb,
  '[
    {"key": "prambanan", "raw_key": "Prambanan", "values": {"Hak Milik": 691, "Hak Guna Bangunan": 42, "Hak Pakai": 58, "Total": 791}},
    {"key": "gantiwarno", "raw_key": "Gantiwarno", "values": {"Hak Milik": 512, "Hak Guna Bangunan": 18, "Hak Pakai": 34, "Total": 564}},
    {"key": "wedi", "raw_key": "Wedi", "values": {"Hak Milik": 620, "Hak Guna Bangunan": 25, "Hak Pakai": 41, "Total": 686}},
    {"key": "bayat", "raw_key": "Bayat", "values": {"Hak Milik": 745, "Hak Guna Bangunan": 19, "Hak Pakai": 28, "Total": 792}},
    {"key": "cawas", "raw_key": "Cawas", "values": {"Hak Milik": 684, "Hak Guna Bangunan": 22, "Hak Pakai": 39, "Total": 745}},
    {"key": "trucuk", "raw_key": "Trucuk", "values": {"Hak Milik": 830, "Hak Guna Bangunan": 31, "Hak Pakai": 44, "Total": 905}},
    {"key": "klaten tengah", "raw_key": "Klaten Tengah", "values": {"Hak Milik": 410, "Hak Guna Bangunan": 115, "Hak Pakai": 62, "Total": 587}},
    {"key": "klaten utara", "raw_key": "Klaten Utara", "values": {"Hak Milik": 530, "Hak Guna Bangunan": 88, "Hak Pakai": 49, "Total": 667}}
  ]'::jsonb,
  TRUE,
  '2025-01-20T09:30:00+07:00'
),
(
  '44444444-4444-4444-8444-202600000251',
  '33333333-3333-4333-8333-202600000008',
  '11111111-1111-4111-8111-111111112026',
  '22222222-2222-4222-8222-222222220001',
  'Rudi Hartono, S.H.',
  '6281229001001',
  'BPN_KDA_2026_Sertifikat.xlsx',
  '2.5.1 BPN',
  'seed/2026/bpn-klaten/BPN_KDA_2026_Sertifikat.xlsx',
  'Kecamatan/District',
  '["Kecamatan/District", "Hak Milik/ Owns Right", "Hak Guna Bangunan/ Building Rights", "Hak Pakai/ Right of Use", "Total/ Total"]'::jsonb,
  '[
    {"key": "prambanan", "raw_key": "01 Prambanan", "values": {"Hak Milik/ Owns Right": 29137, "Hak Guna Bangunan/ Building Rights": 1120, "Hak Pakai/ Right of Use": 850, "Total/ Total": 31107}},
    {"key": "gantiwarno", "raw_key": "02 Gantiwarno", "values": {"Hak Milik/ Owns Right": 21450, "Hak Guna Bangunan/ Building Rights": 310, "Hak Pakai/ Right of Use": 490, "Total/ Total": 22250}},
    {"key": "wedi", "raw_key": "03 Wedi", "values": {"Hak Milik/ Owns Right": 648, "Hak Guna Bangunan/ Building Rights": 27, "Hak Pakai/ Right of Use": 43, "Total/ Total": 718}},
    {"key": "bayat", "raw_key": "04 Bayat", "values": {"Hak Milik/ Owns Right": 790, "Hak Guna Bangunan/ Building Rights": 21, "Hak Pakai/ Right of Use": 30, "Total/ Total": 841}},
    {"key": "cawas", "raw_key": "05 Cawas", "values": {"Hak Milik/ Owns Right": 380, "Hak Guna Bangunan/ Building Rights": 12, "Hak Pakai/ Right of Use": 20, "Total/ Total": 412}},
    {"key": "trucuk", "raw_key": "06 Trucuk", "values": {"Hak Milik/ Owns Right": 0, "Hak Guna Bangunan/ Building Rights": 0, "Hak Pakai/ Right of Use": 0, "Total/ Total": 0}},
    {"key": "klaten tengah", "raw_key": "25 Klaten Tengah", "values": {"Hak Milik/ Owns Right": 445, "Hak Guna Bangunan/ Building Rights": 122, "Hak Pakai/ Right of Use": 65, "Total/ Total": 632}},
    {"key": "klaten utara", "raw_key": "26 Klaten Utara", "values": {"Hak Milik/ Owns Right": 562, "Hak Guna Bangunan/ Building Rights": 94, "Hak Pakai/ Right of Use": 51, "Total/ Total": 707}}
  ]'::jsonb,
  TRUE,
  '2026-01-22T14:15:00+07:00'
),

-- B. Tabel 1.2.1 (Curah Hujan PUPR) Per Bulan Tahun 2025 vs 2026
--    Mendemonstrasikan pencocokan "Januari" <-> "Januari/January" dan anomali musiman
(
  '44444444-4444-4444-8444-202500000121',
  '33333333-3333-4333-8333-202500000003',
  '11111111-1111-4111-8111-111111112025',
  '22222222-2222-4222-8222-222222220002',
  'Agus Setiawan, S.T.',
  '6281229001002',
  'Data_Curah_Hujan_PUPR_2025.xlsx',
  'Curah Hujan Klaten',
  'seed/2025/dinas-pupr/Data_Curah_Hujan_PUPR_2025.xlsx',
  'Bulan',
  '["Bulan", "Jumlah Curah Hujan (mm)", "Jumlah Hari Hujan (hari)"]'::jsonb,
  '[
    {"key": "januari", "raw_key": "Januari", "values": {"Jumlah Curah Hujan (mm)": 312, "Jumlah Hari Hujan (hari)": 19}},
    {"key": "februari", "raw_key": "Februari", "values": {"Jumlah Curah Hujan (mm)": 284, "Jumlah Hari Hujan (hari)": 17}},
    {"key": "maret", "raw_key": "Maret", "values": {"Jumlah Curah Hujan (mm)": 245, "Jumlah Hari Hujan (hari)": 15}},
    {"key": "april", "raw_key": "April", "values": {"Jumlah Curah Hujan (mm)": 168, "Jumlah Hari Hujan (hari)": 11}},
    {"key": "mei", "raw_key": "Mei", "values": {"Jumlah Curah Hujan (mm)": 92, "Jumlah Hari Hujan (hari)": 7}},
    {"key": "juni", "raw_key": "Juni", "values": {"Jumlah Curah Hujan (mm)": 48, "Jumlah Hari Hujan (hari)": 4}},
    {"key": "juli", "raw_key": "Juli", "values": {"Jumlah Curah Hujan (mm)": 22, "Jumlah Hari Hujan (hari)": 2}},
    {"key": "agustus", "raw_key": "Agustus", "values": {"Jumlah Curah Hujan (mm)": 15, "Jumlah Hari Hujan (hari)": 2}},
    {"key": "september", "raw_key": "September", "values": {"Jumlah Curah Hujan (mm)": 38, "Jumlah Hari Hujan (hari)": 3}},
    {"key": "oktober", "raw_key": "Oktober", "values": {"Jumlah Curah Hujan (mm)": 115, "Jumlah Hari Hujan (hari)": 8}},
    {"key": "november", "raw_key": "November", "values": {"Jumlah Curah Hujan (mm)": 228, "Jumlah Hari Hujan (hari)": 14}},
    {"key": "desember", "raw_key": "Desember", "values": {"Jumlah Curah Hujan (mm)": 310, "Jumlah Hari Hujan (hari)": 18}}
  ]'::jsonb,
  TRUE,
  '2025-01-18T11:00:00+07:00'
),
(
  '44444444-4444-4444-8444-202600000121',
  '33333333-3333-4333-8333-202600000003',
  '11111111-1111-4111-8111-111111112026',
  '22222222-2222-4222-8222-222222220002',
  'Agus Setiawan, S.T.',
  '6281229001002',
  'Data Curah Hujan _PUPR_2026.xlsx',
  'Stasiun Klaten KBB',
  'seed/2026/dinas-pupr/Data Curah Hujan _PUPR_2026.xlsx',
  'Bulan/Month',
  '["Bulan/Month", "Jumlah Curah Hujan (mm)/ Rainfall", "Jumlah Hari Hujan (hari)/ Rainy Days"]'::jsonb,
  '[
    {"key": "januari", "raw_key": "Januari/January", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 348, "Jumlah Hari Hujan (hari)/ Rainy Days": 21}},
    {"key": "februari", "raw_key": "Februari/February", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 432, "Jumlah Hari Hujan (hari)/ Rainy Days": 24}},
    {"key": "maret", "raw_key": "Maret/March", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 260, "Jumlah Hari Hujan (hari)/ Rainy Days": 16}},
    {"key": "april", "raw_key": "April/April", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 182, "Jumlah Hari Hujan (hari)/ Rainy Days": 12}},
    {"key": "mei", "raw_key": "Mei/May", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 105, "Jumlah Hari Hujan (hari)/ Rainy Days": 8}},
    {"key": "juni", "raw_key": "Juni/June", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 41, "Jumlah Hari Hujan (hari)/ Rainy Days": 4}},
    {"key": "juli", "raw_key": "Juli/July", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 18, "Jumlah Hari Hujan (hari)/ Rainy Days": 2}},
    {"key": "agustus", "raw_key": "Agustus/August", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 0, "Jumlah Hari Hujan (hari)/ Rainy Days": 0}},
    {"key": "september", "raw_key": "September/September", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 44, "Jumlah Hari Hujan (hari)/ Rainy Days": 4}},
    {"key": "oktober", "raw_key": "Oktober/October", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 195, "Jumlah Hari Hujan (hari)/ Rainy Days": 13}},
    {"key": "november", "raw_key": "November/November", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 254, "Jumlah Hari Hujan (hari)/ Rainy Days": 16}},
    {"key": "desember", "raw_key": "Desember/December", "values": {"Jumlah Curah Hujan (mm)/ Rainfall": 329, "Jumlah Hari Hujan (hari)/ Rainy Days": 19}}
  ]'::jsonb,
  TRUE,
  '2026-01-24T10:45:00+07:00'
),

-- C. Tabel 2.2.1 (Anggota DPRD) Tahun 2025 vs 2026 — 100% Identik (Demo Indikasi Copy-Paste)
(
  '44444444-4444-4444-8444-202500000221',
  '33333333-3333-4333-8333-202500000006',
  '11111111-1111-4111-8111-111111112025',
  '22222222-2222-4222-8222-222222220004',
  'Haryanto, S.H.',
  '6281229001004',
  'DPRD_Anggota_2025.xlsx',
  'Tabel 2.2.1',
  'seed/2025/setwan-dprd/DPRD_Anggota_2025.xlsx',
  'Partai Politik',
  '["Partai Politik", "Laki-laki", "Perempuan", "Jumlah"]'::jsonb,
  '[
    {"key": "pdi perjuangan", "raw_key": "PDI Perjuangan", "values": {"Laki-laki": 13, "Perempuan": 5, "Jumlah": 18}},
    {"key": "partai golkar", "raw_key": "Partai Golkar", "values": {"Laki-laki": 6, "Perempuan": 1, "Jumlah": 7}},
    {"key": "partai gerindra", "raw_key": "Partai Gerindra", "values": {"Laki-laki": 5, "Perempuan": 1, "Jumlah": 6}},
    {"key": "pks", "raw_key": "PKS", "values": {"Laki-laki": 5, "Perempuan": 1, "Jumlah": 6}},
    {"key": "pkb", "raw_key": "PKB", "values": {"Laki-laki": 3, "Perempuan": 1, "Jumlah": 4}},
    {"key": "pan", "raw_key": "PAN", "values": {"Laki-laki": 3, "Perempuan": 0, "Jumlah": 3}},
    {"key": "partai demokrat", "raw_key": "Partai Demokrat", "values": {"Laki-laki": 2, "Perempuan": 1, "Jumlah": 3}},
    {"key": "partai nasdem", "raw_key": "Partai NasDem", "values": {"Laki-laki": 2, "Perempuan": 1, "Jumlah": 3}}
  ]'::jsonb,
  TRUE,
  '2025-01-19T15:10:00+07:00'
),
(
  '44444444-4444-4444-8444-202600000221',
  '33333333-3333-4333-8333-202600000006',
  '11111111-1111-4111-8111-111111112026',
  '22222222-2222-4222-8222-222222220004',
  'Haryanto, S.H.',
  '6281229001004',
  'DPRD_Anggota_2026.xlsx',
  'Tabel 2.2.1',
  'seed/2026/setwan-dprd/DPRD_Anggota_2026.xlsx',
  'Partai Politik',
  '["Partai Politik", "Laki-laki/ Male", "Perempuan/ Female", "Jumlah/ Total"]'::jsonb,
  '[
    {"key": "pdi perjuangan", "raw_key": "01 PDI Perjuangan", "values": {"Laki-laki/ Male": 13, "Perempuan/ Female": 5, "Jumlah/ Total": 18}},
    {"key": "partai golkar", "raw_key": "02 Partai Golkar", "values": {"Laki-laki/ Male": 6, "Perempuan/ Female": 1, "Jumlah/ Total": 7}},
    {"key": "partai gerindra", "raw_key": "03 Partai Gerindra", "values": {"Laki-laki/ Male": 5, "Perempuan/ Female": 1, "Jumlah/ Total": 6}},
    {"key": "pks", "raw_key": "04 PKS", "values": {"Laki-laki/ Male": 5, "Perempuan/ Female": 1, "Jumlah/ Total": 6}},
    {"key": "pkb", "raw_key": "05 PKB", "values": {"Laki-laki/ Male": 3, "Perempuan/ Female": 1, "Jumlah/ Total": 4}},
    {"key": "pan", "raw_key": "06 PAN", "values": {"Laki-laki/ Male": 3, "Perempuan/ Female": 0, "Jumlah/ Total": 3}},
    {"key": "partai demokrat", "raw_key": "07 Partai Demokrat", "values": {"Laki-laki/ Male": 2, "Perempuan/ Female": 1, "Jumlah/ Total": 3}},
    {"key": "partai nasdem", "raw_key": "08 Partai NasDem", "values": {"Laki-laki/ Male": 2, "Perempuan/ Female": 1, "Jumlah/ Total": 3}}
  ]'::jsonb,
  TRUE,
  '2026-01-23T13:20:00+07:00'
)
ON CONFLICT (id) DO NOTHING;
