# SIM-DDA Klaten
**Sistem Evaluasi & Komparasi Data Daerah Dalam Angka**  
Bagian IPDS — Badan Pusat Statistik (BPS) Kabupaten Klaten

Aplikasi web modern berbasis **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase + SheetJS (`xlsx`)** untuk pengumpulan berkas Excel data sektoral dari Dinas/OPD (Pola B — Kode Akses Singkat tanpa password), monitoring pengecekan FGD, dan mesin komparasi angka antar tahun (YoY) otomatis.

---

## Fitur Utama

1. **Portal Dinas/OPD (`/upload` & `/upload/[slug]`) — Keamanan Pola B**
   - Validasi `access_code` (contoh: `BPN26`, `PUPR26`) dilakukan sepenuhnya di sisi server melalui Next.js API Route menggunakan `SUPABASE_SERVICE_ROLE_KEY` sehingga RLS database tetap tertutup dari akses publik (`anon`).
   - Dinas hanya melihat daftar tabel miliknya sendiri, dapat mengunduh **Template Excel Standar** (26 Kecamatan Kabupaten Klaten / 12 Bulan), memilih **Sheet** pada file multi-sheet, memeriksa pratinjau tabel + pratinjau anomali terhadap tahun sebelumnya, lalu mengunggah versi berkas terbaru ke Supabase Storage (`dda-uploads`).
2. **Dashboard Admin IPDS (`/admin`) — 3 Tab Inti**
   - **Tab 1 — Monitoring & FGD**: 4 Kartu KPI, filter Bab 1–13 / OPD / InDesign / Tabel Wajib / PJ, edit cepat inline (InDesign, SIMDASI, PJ Cek Data, Hasil Pengecekan, Hasil Desk FGD), **Import Master Excel** (`List tabel DDA 2026.xlsx`), dan **Ekspor Rekap .xlsx**.
   - **Tab 2 — Perbandingan Angka (YoY)**: Pencocokan otomatis kode wilayah (`01 Prambanan` ↔ `Prambanan`), dwibahasa (`Januari/January` ↔ `Januari`, `Hak Milik/ Owns Right` ↔ `Hak Milik`), penghapusan baris kop & nomor kolom BPS `(-1), (-2)`, slider ambang batas anomali (%) real-time (bawaan 30%), deteksi **Anomali**, **Data Kosong/Hilang**, **Indikasi Copy-Paste (≥90% identik)**, upload pembanding manual, dan **Ekspor Hasil Perbandingan .xlsx**.
   - **Tab 3 — Kelola Tahun & Kode Dinas**: Buka tahun DDA baru (2027+) dengan opsi salin master tabel dari tahun sebelumnya, kelola dinas, tombol **Salin Link & Kode WA**, dan **Acak Ulang Kode**.

---

## Panduan Setup Supabase

1. **Buat Project Supabase Baru** di [supabase.com](https://supabase.com).
2. **Jalankan Skema & RLS:**
   - Buka **SQL Editor** → salin & jalankan seluruh isi [`supabase/schema.sql`](./supabase/schema.sql).
   - Skrip ini otomatis membuat 4 tabel (`dda_years`, `opd_agencies`, `dda_tables`, `table_submissions`), indeks Foreign Key, RLS ketat (menolak akses publik `anon`), dan bucket privat **`dda-uploads`**.
3. **Jalankan Seed Data Contoh:**
   - Salin & jalankan isi [`supabase/seed.sql`](./supabase/seed.sql) untuk mengisi contoh tahun 2025 & 2026, 5 OPD Klaten (`BPN26`, `PUPR26`, `PMD26`, `DPRD26`, `BPS26`), serta data uji komparasi **Tabel 2.5.1 (BPN)**, **Tabel 1.2.1 (PUPR)**, dan **Tabel 2.2.1 (DPRD)**.
4. **Buat Akun Admin IPDS (Supabase Auth):**
   - Buka **Authentication → Providers → Email** lalu **NONAKTIFKAN** *"Allow new users to sign up"* agar publik tidak bisa mendaftar sendiri.
   - Buka **Authentication → Users → Add user → Create new user** untuk membuat 1 akun Admin IPDS (email & password, centang *Auto Confirm User*).
5. **Konfigurasi Environment Variables:**
   - Salin `.env.example` menjadi `.env.local` lalu isi dari **Project Settings → API**:
     ```env
     NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
     NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
     SUPABASE_SERVICE_ROLE_KEY=eyJ...
     SUPABASE_STORAGE_BUCKET=dda-uploads
     ```
   - *Catatan:* Jangan pernah menambahkan awalan `NEXT_PUBLIC_` pada `SUPABASE_SERVICE_ROLE_KEY`.

---

## Menjalankan Lokal & Deploy ke Vercel

### Menjalankan Lokal
```bash
npm install
npm run dev
```
Buka `http://localhost:3000`.  
*(Jika `.env.local` belum diisi, aplikasi otomatis berjalan dalam **Mode Demo Lokal** menggunakan data seed agar seluruh fitur langsung dapat diuji.)*

### Deploy ke Vercel (Free Tier)
1. Push folder `sim_dda` ke repository GitHub.
2. Di [vercel.com](https://vercel.com), klik **Add New → Project** dan pilih repository tersebut.
3. Masukkan 4 variabel environment (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`) di **Settings → Environment Variables**.
4. Klik **Deploy**.
