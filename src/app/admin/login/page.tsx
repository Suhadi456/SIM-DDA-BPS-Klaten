"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardCheck,
  Eye,
  EyeOff,
  GitCompareArrows,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Play,
  ShieldAlert,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

interface AuthStatusResponse {
  mode: "neon" | "demo";
  dbReady: boolean;
  authReady: boolean;
  missingEnv: string[];
}

export default function AdminLoginPage() {
  const router = useRouter();
  const toast = useToast();

  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/status")
      .then((res) => res.json() as Promise<AuthStatusResponse>)
      .then((json) => {
        if (active) setStatus(json);
      })
      .catch(() => {
        if (active) {
          setStatus({
            mode: "demo",
            dbReady: false,
            authReady: false,
            missingEnv: ["DATABASE_URL"],
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const neonReady = status?.mode === "neon";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!neonReady) {
      setErrorMsg(
        "Variabel DATABASE_URL Neon (.env.local) belum diisi. Gunakan Mode Demo Lokal di bawah untuk menguji dashboard terlebih dahulu."
      );
      return;
    }

    if (!email.trim() || !password) {
      setErrorMsg("Alamat email dan kata sandi wajib diisi.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setErrorMsg(
          data.error || "Email atau kata sandi Admin IPDS tidak sesuai."
        );
        return;
      }

      toast.success(
        "Berhasil masuk",
        "Selamat datang di Dashboard SIM-DDA Klaten."
      );
      router.replace("/admin");
      router.refresh();
    } catch {
      setErrorMsg("Tidak dapat menghubungi server. Coba beberapa saat lagi.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setErrorMsg(null);
    setDemoLoading(true);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login" }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(d.error || "Mode Demo tidak tersedia.");
        return;
      }
      toast.success(
        "Masuk Mode Demo Lokal",
        "Menggunakan data seed BPN 2.5.1, PUPR 1.2.1 & DPRD 2.2.1."
      );
      router.replace("/admin");
      router.refresh();
    } catch {
      setErrorMsg("Gagal memulai sesi demo lokal.");
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-[#F8FAFC] lg:grid-cols-12">
      {/* Garis tri-warna resmi BPS */}
      <div className="bps-tricolor-bar fixed top-0 right-0 left-0 z-50 h-[3px]" />

      {/* Panel Kiri Identitas BPS Klaten */}
      <section className="bps-heritage-panel relative flex flex-col justify-between px-6 py-10 text-white sm:px-10 lg:col-span-5 lg:px-12 lg:py-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white p-2 shadow-xs">
              <img
                src="/images/logo-bps.png"
                alt="Logo BPS"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-white">
                Badan Pusat Statistik
              </p>
              <p className="text-xs text-sky-200/85">
                Kabupaten Klaten &middot; IPDS
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/15 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Beranda
          </Link>
        </div>

        <div className="my-10 space-y-6 lg:my-0">
          <div className="space-y-3">
            <h1 className="text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
              SIM-DDA Klaten
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-slate-200/90">
              Sistem Evaluasi &amp; Komparasi Data Daerah Dalam Angka untuk
              koordinasi pengumpulan data sektoral OPD, verifikasi FGD, dan
              deteksi anomali angka antar tahun.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/6 p-3.5">
              <ClipboardCheck className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Monitoring &amp; Pengecekan FGD Inline
                </p>
                <p className="text-xs text-slate-300">
                  Pantau status InDesign, SIMDASI, pembagian PJ, dan hasil desk
                  FGD dalam satu tabel ringkas.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/6 p-3.5">
              <GitCompareArrows className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Mesin Komparasi Excel YoY Pintar
                </p>
                <p className="text-xs text-slate-300">
                  Otomatis mencocokkan kode kecamatan &amp; header dwibahasa serta
                  menandai anomali, data hilang, dan indikasi copy-paste.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/6 p-3.5">
              <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Akses Portal Dinas Tanpa Password (Pola B)
                </p>
                <p className="text-xs text-slate-300">
                  Setiap dinas mendapat kode singkat &amp; link unik yang
                  divalidasi ketat di sisi server.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 pt-5 text-xs text-slate-300/80">
          <span>Bagian IPDS BPS Klaten</span>
          <span>Neon PostgreSQL &amp; JWT Auth</span>
        </div>
      </section>

      {/* Panel Kanan Form Login */}
      <section className="flex items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="mb-6">
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Masuk Admin IPDS
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Masuk menggunakan akun Administrator IPDS BPS Kabupaten Klaten.
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs leading-relaxed text-red-700">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {status?.mode === "neon" && !status.authReady && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
              <p className="font-bold">Konfigurasi Auth belum lengkap:</p>
              <p className="mt-1">
                Tambahkan variabel{" "}
                <strong className="font-mono-code">
                  {status.missingEnv.join(", ")}
                </strong>{" "}
                di Environment Variables (.env.local / Vercel).
              </p>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Alamat Email Admin
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ipds@bps3310.go.id"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#005BAA] focus:ring-2 focus:ring-[#005BAA]/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-10 pl-10 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#005BAA] focus:ring-2 focus:ring-[#005BAA]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label="Tampilkan atau sembunyikan kata sandi"
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !neonReady}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#005BAA] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#004889] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memverifikasi...
                </>
              ) : (
                <>
                  Masuk Dashboard Admin
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {status && !neonReady && (
            <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/80 p-4">
              <div className="mb-3 flex items-start gap-2.5">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                <div>
                  <p className="text-xs font-bold text-amber-950">
                    Koneksi Neon PostgreSQL (.env.local) belum diaktifkan
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-amber-900/85">
                    Anda tetap dapat menguji seluruh 3 tab Dashboard IPDS &amp;
                    mesin komparasi YoY menggunakan data seed lokal sebelum
                    menghubungkan Neon.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleDemoLogin()}
                disabled={demoLoading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#16395b] disabled:opacity-60"
              >
                <Play className="h-4 w-4 fill-current" />
                {demoLoading
                  ? "Membuka Dashboard..."
                  : "Masuk Mode Demo Lokal (Admin IPDS)"}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
