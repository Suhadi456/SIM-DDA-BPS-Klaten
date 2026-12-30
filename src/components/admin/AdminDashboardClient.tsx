"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ClipboardCheck,
  ExternalLink,
  GitCompareArrows,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import MonitoringTab from "@/components/admin/MonitoringTab";
import CompareYoYTab from "@/components/admin/CompareYoYTab";
import ManageTab from "@/components/admin/ManageTab";
import { useToast } from "@/components/ui/ToastProvider";
import type { DdaTable, DdaYear, OpdAgency } from "@/types/dda";

type AdminTabId = "monitoring" | "compare" | "manage";

interface OverviewPayload {
  mode: "supabase" | "demo";
  adminEmail: string | null;
  years: DdaYear[];
  selectedYear: DdaYear | null;
  agencies: OpdAgency[];
  tables: DdaTable[];
  stats: {
    totalTables: number;
    uploadedCount: number;
    indesignDoneCount: number;
    wajibTotalCount: number;
    wajibDoneCount: number;
  };
}

export default function AdminDashboardClient() {
  const router = useRouter();
  const toast = useToast();

  // Default tab: Monitoring & FGD
  const [activeTab, setActiveTab] = useState<AdminTabId>("monitoring");
  const [compareJump, setCompareJump] = useState<{
    noTabel: string;
    seq: number;
  }>({ noTabel: "", seq: 0 });
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(
    async (yearId?: string) => {
      setLoading(true);
      try {
        const qs = yearId ? `?yearId=${encodeURIComponent(yearId)}` : "";
        const res = await fetch(`/api/admin/overview${qs}`);
        if (res.status === 401) {
          router.replace("/admin/login");
          return;
        }
        const json = (await res.json()) as OverviewPayload & { error?: string };
        if (!res.ok) {
          toast.error("Gagal memuat dashboard", json.error);
          return;
        }
        setData(json);
        if (json.selectedYear?.id) {
          setSelectedYearId(json.selectedYear.id);
        }
      } catch {
        toast.error("Gagal menghubungi server.");
      } finally {
        setLoading(false);
      }
    },
    [router, toast]
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleLogout = async () => {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    } else {
      await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
    }
    toast.info("Anda telah keluar dari Admin IPDS.");
    router.replace("/admin/login");
    router.refresh();
  };

  const handleJumpCompare = (noTabel: string) => {
    setCompareJump((prev) => ({ noTabel, seq: prev.seq + 1 }));
    setActiveTab("compare");
  };

  const tabs: Array<{
    id: AdminTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "monitoring", label: "Monitoring & FGD", icon: ClipboardCheck },
    { id: "compare", label: "Perbandingan Angka (YoY)", icon: GitCompareArrows },
    { id: "manage", label: "Kelola Tahun & Kode Dinas", icon: KeyRound },
  ];

  return (
    <div className="min-h-dvh bg-[#F8FAFC]">
      {/* Garis aksen tri-warna resmi BPS */}
      <div className="bps-tricolor-bar fixed top-0 right-0 left-0 z-50 h-[3px]" />

      {/* Header Navy BPS Klaten */}
      <header className="sticky top-0 z-30 border-b border-slate-800/40 bg-[#0F2942] pt-[3px] text-white shadow-xs">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1.5">
              <img
                src="/images/logo-bps.png"
                alt="Logo BPS"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-bold text-white">
                  SIM-DDA Klaten
                </p>
                {data && (
                  <span
                    className={`hidden items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-flex ${
                      data.mode === "supabase"
                        ? "bg-emerald-500/20 text-emerald-200"
                        : "bg-amber-500/20 text-amber-200"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        data.mode === "supabase"
                          ? "bg-emerald-400"
                          : "bg-amber-400"
                      }`}
                    />
                    {data.mode === "supabase"
                      ? "Supabase Live"
                      : "Mode Demo Lokal"}
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-sky-200/80">
                Dashboard Bagian IPDS &middot; BPS Kabupaten Klaten
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/upload"
              target="_blank"
              className="hidden items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15 md:inline-flex"
            >
              <ExternalLink className="h-3.5 w-3.5 text-sky-300" />
              Portal Dinas
            </Link>

            <button
              type="button"
              onClick={() => void loadOverview(selectedYearId || undefined)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Segarkan</span>
            </button>

            <div className="hidden border-l border-white/15 pl-2.5 text-right lg:block">
              <p className="text-xs font-semibold text-white">Admin IPDS</p>
              <p className="max-w-[170px] truncate text-[11px] text-sky-200/80">
                {data?.adminEmail ?? ""}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Keluar"
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/30 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-100 hover:bg-red-500/25"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>

        {/* Navigasi 3 Tab Inti */}
        <div className="border-t border-white/10 bg-[#0A1E32]">
          <div className="mx-auto flex max-w-[1440px] gap-1 overflow-x-auto px-4 py-2 sm:px-6">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    isActive
                      ? "bg-[#005BAA] text-white shadow-xs"
                      : "text-slate-300 hover:bg-white/8 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Area Konten Tab */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {!data ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-20 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#005BAA]" />
            Memuat data SIM-DDA Klaten...
          </div>
        ) : (
          <>
            {activeTab === "monitoring" && (
              <MonitoringTab
                years={data.years}
                selectedYear={data.selectedYear}
                onSelectYear={(yearId) => {
                  setSelectedYearId(yearId);
                  void loadOverview(yearId);
                }}
                agencies={data.agencies}
                tables={data.tables}
                stats={data.stats}
                onRefresh={() => loadOverview(selectedYearId || undefined)}
                onJumpCompare={handleJumpCompare}
              />
            )}

            {activeTab === "compare" && (
              <CompareYoYTab
                initialNoTabel={compareJump.noTabel}
                jumpSeq={compareJump.seq}
              />
            )}

            {activeTab === "manage" && (
              <ManageTab
                years={data.years}
                agencies={data.agencies}
                onRefresh={() => loadOverview(selectedYearId || undefined)}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
