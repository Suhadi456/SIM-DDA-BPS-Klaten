"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  FileSpreadsheet,
  GitCompareArrows,
  KeyRound,
  Loader2,
  ShieldCheck,
} from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const [accessCode, setAccessCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePortalEnter = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = accessCode.trim().toUpperCase();
    if (!clean) {
      setErrorMsg("Masukkan kode akses singkat dari BPS Kabupaten Klaten.");
      return;
    }

    setErrorMsg(null);
    setChecking(true);
    try {
      const res = await fetch("/api/portal/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: clean }),
      });
      const data = (await res.json()) as {
        agency?: { slug: string; access_code: string };
        error?: string;
      };

      if (!res.ok || !data.agency) {
        setErrorMsg(data.error || "Kode akses tidak ditemukan.");
        return;
      }

      router.push(
        `/upload/${encodeURIComponent(data.agency.slug)}?code=${encodeURIComponent(
          data.agency.access_code
        )}`
      );
    } catch {
      setErrorMsg("Tidak dapat menghubungi server. Coba beberapa saat lagi.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="bps-paper-canvas flex min-h-dvh flex-col">
      {/* Garis tri-warna resmi BPS ala WebGIS BPS Klaten */}
      <div className="bps-tricolor-bar fixed top-0 right-0 left-0 z-50 h-[3px]" />

      {/* Floating Capsule Navbar ala WebGIS BPS Klaten */}
      <header className="sticky top-3 z-40 flex justify-center px-4 pt-3">
        <div className="flex w-full max-w-5xl items-center justify-between gap-3 rounded-full border border-slate-900/10 bg-white/95 px-4 py-2 backdrop-blur-md">
          <Link href="/" className="flex items-center gap-2.5 pl-1">
            <img
              src="/images/logo-bps.png"
              alt="Logo BPS Kabupaten Klaten"
              className="h-7 w-auto object-contain"
            />
            <div className="leading-tight">
              <p className="text-xs font-extrabold text-[#0F2942] sm:text-sm">
                SIM-DDA KLATEN
              </p>
              <p className="hidden text-[11px] text-slate-500 sm:block">
                Bagian IPDS &middot; BPS Kabupaten Klaten
              </p>
            </div>
          </Link>

          <nav className="flex items-center gap-1 text-xs font-semibold">
            <Link
              href="/upload"
              className="rounded-full px-3 py-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#0F2942]"
            >
              Portal Dinas
            </Link>
            <Link
              href="/admin/login"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0F2942] px-3.5 py-1.5 text-white transition-colors hover:bg-[#005BAA]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-sky-300" />
              Admin IPDS
            </Link>
          </nav>
        </div>
      </header>

      {/* Konten Utama */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="mb-8 max-w-2xl">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#005BAA]">
            <GitCompareArrows className="h-3.5 w-3.5" />
            Publikasi Kabupaten Klaten Dalam Angka (DDA)
          </p>
          <h1 className="mt-2 text-2xl font-extrabold text-balance text-[#0F2942] sm:text-3xl">
            Sistem Evaluasi &amp; Komparasi Data Daerah Dalam Angka
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-pretty text-slate-600">
            Satu pintu penyerahan berkas Excel data sektoral dari Dinas/OPD serta
            komparasi angka antar tahun (YoY) untuk percepatan FGD dan penyusunan
            publikasi DDA Kabupaten Klaten.
          </p>
        </div>

        {/* Dua Panel Utama Flat & Tegas */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Panel 1: Portal Unggah Data Dinas/OPD */}
          <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-[#005BAA]">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-[11px] font-bold text-[#005BAA] uppercase">
                    Produsen Data Sektoral
                  </span>
                  <h2 className="text-base font-bold text-slate-900">
                    Portal Unggah Data Dinas / OPD
                  </h2>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
                Tanpa akun atau kata sandi. Masukkan{" "}
                <strong className="text-slate-900">Kode Akses Singkat</strong> dari
                Tim IPDS BPS Klaten untuk mengunduh template Excel dan mengunggah
                berkas tabel instansi Anda.
              </p>

              <form onSubmit={handlePortalEnter} className="mt-5 space-y-3">
                <div>
                  <label
                    htmlFor="access-code-input"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Kode Akses Dinas
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="access-code-input"
                      type="text"
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                      placeholder="Contoh: BPN26 atau PUPR26"
                      className="font-mono-code w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm font-semibold text-slate-900 uppercase outline-none transition-colors placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-[#005BAA]"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={checking}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#005BAA] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#004889] disabled:opacity-60"
                >
                  {checking ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memeriksa Kode...
                    </>
                  ) : (
                    <>
                      Buka Portal Dinas
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3.5 text-xs text-slate-500">
              <span>Contoh kode demo:</span>
              <div className="flex flex-wrap gap-1.5">
                {["BPN26", "PUPR26", "DPRD26"].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setAccessCode(sample)}
                    className="font-mono-code rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-[#005BAA] hover:text-[#005BAA]"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Panel 2: Masuk Admin IPDS */}
          <section className="bps-heritage-panel flex flex-col justify-between rounded-xl border border-[#0F2942] p-6 text-white">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-sky-300">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-[11px] font-bold text-sky-300 uppercase">
                    Internal BPS Kabupaten Klaten
                  </span>
                  <h2 className="text-base font-bold text-white">
                    Workspace Admin IPDS
                  </h2>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-200 sm:text-sm">
                Workspace khusus Tim IPDS untuk membandingkan angka antar tahun
                secara instan, memantau progres entri InDesign/SIMDASI &amp; FGD,
                serta mengelola kode akses dinas.
              </p>

              <ul className="mt-5 divide-y divide-white/10 border-t border-b border-white/10 text-xs text-slate-100">
                <li className="flex items-center gap-2.5 py-2.5">
                  <GitCompareArrows className="h-4 w-4 shrink-0 text-emerald-300" />
                  <span>
                    Bandingkan Data YoY &amp; Bandingkan Cepat 2 File Excel
                  </span>
                </li>
                <li className="flex items-center gap-2.5 py-2.5">
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-sky-300" />
                  <span>
                    Monitoring Progres &amp; FGD Bergaya Spreadsheet Ringkas
                  </span>
                </li>
                <li className="flex items-center gap-2.5 py-2.5">
                  <KeyRound className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    Kelola Tahun DDA (2025–2027+) &amp; Salin Link/Kode WA OPD
                  </span>
                </li>
              </ul>
            </div>

            <div className="mt-6">
              <Link
                href="/admin/login"
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-[#0F2942] transition-colors hover:bg-sky-50"
              >
                Masuk Admin IPDS
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200/80 bg-white/75 py-3.5 text-center text-xs text-slate-500">
        &copy; {new Date().getFullYear()} Badan Pusat Statistik Kabupaten Klaten
        &middot; Bagian IPDS
      </footer>
    </div>
  );
}
