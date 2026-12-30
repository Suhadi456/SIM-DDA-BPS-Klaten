# SIM-DDA Klaten
**Sistem Evaluasi & Komparasi Data Daerah Dalam Angka**  
Bagian IPDS — Badan Pusat Statistik (BPS) Kabupaten Klaten

Aplikasi web modern berbasis **Next.js (App Router) + TypeScript + Tailwind CSS + Neon PostgreSQL + JWT Cookie Auth (`jose`) + SheetJS (`xlsx`)** untuk pengumpulan berkas Excel data sektoral dari Dinas/OPD (Pola B — Kode Akses Singkat tanpa password), monitoring pengecekan FGD, dan mesin komparasi angka antar tahun (YoY) otomatis.

---

## Fitur Utama

1. **Portal Dinas/OPD (`/upload` & `/upload/[slug]`) — Keamanan Pola B**
   - Validasi `access_code` (contoh: `BPN26`, `PUPR26`) dilakukan sepenuhnya di sisi server melalui Next.js API Route dengan koneksi database privat (tidak ada kredensial database yang terekspos ke browser).
   - Dinas hanya melihat daftar tabel miliknya sendiri, dapat mengunduh **Template Excel Standar** (26 Kecamatan Kabupaten Klaten / 12 Bulan), memilih **Sheet** pada file multi-sheet, memeriksa pratinjau tabel + pratinjau anomali terhadap tahun sebelumnya, mengunggah versi berkas terbaru (disimpan atomik ke tabel `submission_files` di Neon), dan mencetak **Bukti Penyerahan Berkas**.
2. **Dashboard Admin IPDS (`/admin`) — 3 Tab Inti**
   - **Tab 1 — Monitoring & FGD**: 4 Kartu KPI, filter Bab 1–13 / OPD / Upload / InDesign / Tabel Wajib / PJ, edit cepat inline (InDesign, SIMDASI, PJ Cek Data, Hasil Pengecekan, Hasil Desk FGD), riwayat versi & unduh file asli, **Tambah Tabel**, **Import Master Excel** (`List tabel DDA 2026.xlsx`), dan **Ekspor Rekap .xlsx**.
   - **Tab 2 — Perbandingan Angka (YoY) + Bandingkan Cepat (2 File)**: Pencocokan otomatis kode wilayah (`01 Prambanan` ↔ `Prambanan`), dwibahasa (`Januari/January` ↔ `Januari`, `Hak Milik/ Owns Right` ↔ `Hak Milik`), penghapusan baris kop & nomor kolom BPS `(-1), (-2)`, slider ambang batas anomali (%) real-time (bawaan 30%), deteksi **Anomali**, **Data Kosong/Hilang**, **Indikasi Copy-Paste (≥90% identik)**, mode **Bandingkan Cepat (2 File Excel)** langsung di browser, upload pembanding manual, dan **Ekspor Hasil Perbandingan .xlsx**.
   - **Tab 3 — Kelola Tahun & Kode Dinas**: Buka tahun DDA baru (2027+) dengan opsi salin master tabel dari tahun sebelumnya, kelola dinas, tombol **Salin Link & Kode WA**, dan **Acak Ulang Kode**.

---

## Panduan Setup Neon PostgreSQL (Gratis & Tanpa Auto-Pause 7 Hari)

1. **Buat Project Neon Baru** di [console.neon.tech](https://console.neon.tech):
   - Nama project: `sim-dda-klaten`
   - Region: **AWS Asia Pacific (Singapore) — `ap-southeast-1`**
2. **Jalankan Skema Database:**
   - Buka menu **SQL Editor** di Neon Console.
   - Salin & jalankan seluruh isi [`db/schema.sql`](./db/schema.sql).
   - Skrip ini membuat 6 tabel (`admin_users`, `dda_years`, `opd_agencies`, `dda_tables`, `table_submissions`, `submission_files`) beserta seluruh indeks dan trigger `updated_at`.
3. **Jalankan Seed Data Contoh (opsional untuk demo/uji awal):**
   - Salin & jalankan isi [`db/seed.sql`](./db/seed.sql) untuk mengisi tahun 2025 & 2026, 5 OPD contoh (`BPN26`, `PUPR26`, `PMD26`, `DPRD26`, `BPS26`), serta data uji komparasi **Tabel 2.5.1 (BPN)**, **Tabel 1.2.1 (PUPR)**, dan **Tabel 2.2.1 (DPRD)**.
4. **Salin Connection String:**
   - Buka tombol **Connect** di Dashboard Neon → pilih **Pooled connection** → salin URL `postgresql://...` untuk `DATABASE_URL`.
5. **Konfigurasi Environment Variables:**
   - Salin `.env.example` menjadi `.env.local` (untuk lokal) atau masukkan ke **Vercel → Project Settings → Environment Variables**:
     ```env
     DATABASE_URL=postgresql://neondb_owner:...@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
     AUTH_SECRET=string-acak-minimal-32-karakter-rahasia
     ADMIN_EMAIL=ipds@bps3310.go.id
     ADMIN_PASSWORD=password-admin-yang-kuat
     ```

---

## Menjalankan Lokal & Deploy ke Vercel

### Menjalankan Lokal
```bash
npm install
npm run dev
```
Buka `http://localhost:3000`.  
*(Jika `.env.local` / `DATABASE_URL` belum diisi, aplikasi otomatis berjalan dalam **Mode Demo Lokal** menggunakan data seed agar seluruh fitur tetap bisa diuji secara offline.)*

### Deploy ke Vercel (Free Tier)
1. Push folder `sim_dda` ke repository GitHub.
2. Di [vercel.com/new](https://vercel.com/new), klik **Import** pada repository tersebut.
3. Masukkan 4 variabel environment (`DATABASE_URL`, `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`) di **Environment Variables**.
4. Klik **Deploy**.
