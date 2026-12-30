"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Printer,
  Upload,
  X,
} from "lucide-react";
import { formatDateTimeID, getChapterName } from "@/lib/constants";
import { downloadTemplateExcel } from "@/lib/excel-export";
import ExcelUploadModal from "@/components/portal/ExcelUploadModal";
import { useToast } from "@/components/ui/ToastProvider";
import type { DdaTable, DdaYear, OpdAgency, TableSubmission } from "@/types/dda";

interface PortalData {
  agency: OpdAgency;
  years: DdaYear[];
  selectedYear: DdaYear | null;
  tables: DdaTable[];
}

interface ReceiptState {
  tableNo: string;
  tableTitle: string;
  year: number;
  agencyName: string;
  submission: TableSubmission;
}

export default function PortalClient({
  slug,
  initialCode = "",
}: {
  slug?: string;
  initialCode?: string;
}) {
  const toast = useToast();
  const [codeInput, setCodeInput] = useState(initialCode.toUpperCase());
  const [activeCode, setActiveCode] = useState(initialCode.toUpperCase());
  const [portalData, setPortalData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(Boolean(initialCode));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [uploadTarget, setUploadTarget] = useState<DdaTable | null>(null);
  const [receipt, setReceipt] = useState<ReceiptState | null>(null);

  const fetchPortal = useCallback(
    async (code: string, yearId?: string) => {
      const clean = code.trim().toUpperCase();
      if (!clean) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/portal/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: clean, slug, yearId }),
        });
        const data = (await res.json()) as PortalData & { error?: string };
        if (!res.ok || !data.agency) {
          setPortalData(null);
          setErrorMsg(data.error || "Kode akses tidak valid.");
          return;
        }
        setPortalData(data);
        setActiveCode(clean);
      } catch {
        setErrorMsg("Gagal terhubung ke server.");
      } finally {
        setLoading(false);
      }
    },
    [slug]
  );

  useEffect(() => {
    if (initialCode) {
      void fetchPortal(initialCode);
    }
  }, [initialCode, fetchPortal]);

  const handleCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchPortal(codeInput);
  };

  const handleYearChange = (nextYearId: string) => {
    void fetchPortal(activeCode, nextYearId);
  };

  const uploadedCount =
    portalData?.tables.filter((t) => t.has_submission).length ?? 0;
  const totalTables = portalData?.tables.length ?? 0;

  return (
    <div className="bps-paper-canvas min-h-dvh">
      {/* Garis tri-warna resmi BPS ala WebGIS BPS Klaten */}
      <div className="bps-tricolor-bar fixed top-0 right-0 left-0 z-50 h-[3px] print:hidden" />

      {/* Floating Capsule Navbar ala WebGIS BPS Klaten */}
      <header className="sticky top-3 z-40 flex justify-center px-4 pt-3 print:hidden">
        <div className="flex w-full max-w-6xl items-center justify-between gap-3 rounded-full border border-slate-900/10 bg-white/95 px-4 py-2 backdrop-blur-md">
          <div className="flex items-center gap-2.5 pl-1">
            <img
              src="/images/logo-bps.png"
              alt="Logo BPS"
              className="h-7 w-auto object-contain"
            />
            <div className="leading-tight">
              <p className="text-xs font-extrabold text-[#0F2942] sm:text-sm">
                PORTAL DINAS &middot; SIM-DDA KLATEN
              </p>
              <p className="hidden text-[11px] text-slate-500 sm:block">
                Penyerahan Berkas Excel Data Sektoral BPS Kabupaten Klaten
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#005BAA] hover:text-[#005BAA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Beranda
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 print:hidden">
        {!portalData ? (
          /* Gerbang Kode Akses Dinas (Pola B) */
          <div className="mx-auto mt-6 max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-[#005BAA]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-900">
                  Masukkan Kode Akses Dinas
                </h1>
                <p className="text-xs text-slate-500">
                  {slug
                    ? `Verifikasi akses untuk instansi (${slug})`
                    : "Gunakan kode singkat dari WhatsApp Tim IPDS BPS Klaten"}
                </p>
              </div>
            </div>

            <form onSubmit={handleCodeSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Kode Akses
                </label>
                <input
                  type="text"
                  required
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="Contoh: BPN26, PUPR26, PMD26"
                  className="font-mono-code w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold uppercase outline-none focus:border-[#005BAA]"
                />
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#005BAA] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004889] disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memverifikasi...
                  </>
                ) : (
                  "Masuk Portal Unggah"
                )}
              </button>
            </form>
          </div>
        ) : (
          /* Workspace Flat Khusus 1 Dinas Terverifikasi */
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {/* Baris 1: Identitas Instansi & Pilih Tahun */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-base font-bold text-slate-900">
                    {portalData.agency.name}
                  </h1>
                  <span className="font-mono-code rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[11px] font-bold text-[#005BAA]">
                    {portalData.agency.access_code}
                  </span>
                  <span className="tabular-nums text-xs font-semibold text-emerald-700">
                    &middot; {uploadedCount}/{totalTables} Terunggah
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Hanya menampilkan daftar tabel DDA milik instansi Anda.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs">
                  <Calendar className="h-3.5 w-3.5 text-slate-500" />
                  <label htmlFor="portal-year" className="font-medium text-slate-600">
                    Tahun:
                  </label>
                  <select
                    id="portal-year"
                    value={portalData.selectedYear?.id ?? ""}
                    onChange={(e) => handleYearChange(e.target.value)}
                    className="bg-transparent font-bold text-slate-900 outline-none"
                  >
                    {portalData.years.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.year} {y.is_active ? "(Aktif)" : "(Arsip)"}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPortalData(null);
                    setCodeInput("");
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Ganti Dinas
                </button>
              </div>
            </div>

            {/* Baris 2: Strip Tipis Template Standar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2 text-xs sm:px-5">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#005BAA]" />
                Template Excel standar BPS (1 baris header bersih):
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    downloadTemplateExcel("kecamatan", {
                      year: portalData.selectedYear?.year,
                    });
                    toast.success(
                      "Template 26 Kecamatan diunduh",
                      "Silakan isi kolom angka lalu unggah kembali."
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#005BAA]/30 bg-white px-2.5 py-1 font-semibold text-[#005BAA] hover:bg-sky-50"
                >
                  <Download className="h-3 w-3" />
                  26 Kecamatan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadTemplateExcel("bulan", {
                      year: portalData.selectedYear?.year,
                    });
                    toast.success(
                      "Template 12 Bulan diunduh",
                      "Berisi Januari–Desember siap isi."
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#005BAA]/30 bg-white px-2.5 py-1 font-semibold text-[#005BAA] hover:bg-sky-50"
                >
                  <Download className="h-3 w-3" />
                  12 Bulan
                </button>
                {loading && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                )}
              </div>
            </div>

            {/* Tabel Daftar Tabel Milik Dinas */}
            {portalData.tables.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-slate-500">
                Belum ada daftar tabel DDA yang ditugaskan ke instansi ini pada tahun{" "}
                {portalData.selectedYear?.year}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="w-24 px-3 py-2 font-semibold">No Tabel</th>
                      <th className="px-3 py-2 font-semibold">Judul Tabel &amp; Bab</th>
                      <th className="w-32 px-3 py-2 font-semibold">Status</th>
                      <th className="w-56 px-3 py-2 font-semibold">Versi Terakhir</th>
                      <th className="w-36 px-3 py-2 text-right font-semibold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {portalData.tables.map((tbl) => (
                      <tr key={tbl.id} className="hover:bg-slate-50/70">
                        <td className="font-mono-code px-3 py-2 font-bold text-[#005BAA]">
                          <span>{tbl.no_tabel}</span>
                          {tbl.is_wajib && (
                            <span
                              title="Tabel Wajib"
                              className="ml-1.5 rounded bg-amber-100 px-1 py-0.5 font-sans text-[10px] font-bold text-amber-800"
                            >
                              Wajib
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">{tbl.judul}</p>
                          <p className="text-[11px] text-slate-500">
                            Bab {tbl.bab} &mdash; {getChapterName(tbl.bab)}
                          </p>
                        </td>
                        <td className="px-3 py-2">
                          {tbl.has_submission ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Sudah Upload
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Clock className="h-3.5 w-3.5" />
                              Belum Upload
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">
                          {tbl.latest_submission ? (
                            <div>
                              <p className="font-mono-code max-w-[210px] truncate font-medium text-slate-800">
                                {tbl.latest_submission.file_name}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                {formatDateTimeID(
                                  tbl.latest_submission.uploaded_at
                                )}
                              </p>
                            </div>
                          ) : (
                            <span className="text-slate-400">&mdash;</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setUploadTarget(tbl)}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                              tbl.has_submission
                                ? "border border-slate-200 bg-white text-slate-700 hover:border-[#005BAA] hover:text-[#005BAA]"
                                : "bg-[#005BAA] text-white hover:bg-[#004889]"
                            }`}
                          >
                            <Upload className="h-3 w-3" />
                            {tbl.has_submission ? "Upload Revisi" : "Upload Excel"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>

      {portalData && uploadTarget && portalData.selectedYear && (
        <ExcelUploadModal
          open={Boolean(uploadTarget)}
          onClose={() => setUploadTarget(null)}
          title={`Unggah Data Tabel ${uploadTarget.no_tabel} (${portalData.selectedYear.year})`}
          subtitle={uploadTarget.judul}
          mode="portal"
          ddaTableId={uploadTarget.id}
          yearId={portalData.selectedYear.id}
          accessCode={activeCode}
          opdSlug={portalData.agency.slug}
          defaultPicName={portalData.agency.pic_name}
          defaultPicWhatsapp={portalData.agency.pic_whatsapp}
          onUploaded={(res) => {
            if (res?.storageWarning) {
              toast.info("Data tersimpan dengan catatan Storage", res.storageWarning);
            } else {
              toast.success(
                "Berkas berhasil diunggah",
                `Data Tabel ${uploadTarget.no_tabel} telah tersimpan untuk evaluasi IPDS.`
              );
            }
            if (res?.submission && portalData.selectedYear) {
              setReceipt({
                tableNo: uploadTarget.no_tabel,
                tableTitle: uploadTarget.judul,
                year: portalData.selectedYear.year,
                agencyName: portalData.agency.name,
                submission: res.submission,
              });
            }
            void fetchPortal(activeCode, portalData.selectedYear?.id);
          }}
        />
      )}

      {/* Modal Bukti Unggah Ringkas (Dapat Dicetak / Screenshot Operator OPD) */}
      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px] print:static print:bg-white print:p-0">
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl print:max-w-none print:border-0 print:shadow-none">
            <div className="border-b border-slate-200 bg-[#0F2942] px-5 py-3.5 text-white print:bg-white print:text-slate-900">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 print:text-emerald-700" />
                  <div>
                    <h3 className="text-sm font-bold">
                      Bukti Penyerahan Berkas DDA {receipt.year}
                    </h3>
                    <p className="text-[11px] text-sky-200/85 print:text-slate-500">
                      BPS Kabupaten Klaten &middot; SIM-DDA Klaten
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReceipt(null)}
                  aria-label="Tutup bukti unggah"
                  className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white print:hidden"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5 p-5 text-xs">
              <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                <span className="text-slate-500">ID Registrasi</span>
                <span className="font-mono-code font-bold text-[#005BAA]">
                  {receipt.submission.id.slice(0, 8).toUpperCase()}
                </span>
              </div>
              <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                <span className="text-slate-500">Waktu Unggah</span>
                <span className="font-semibold text-slate-900">
                  {formatDateTimeID(receipt.submission.uploaded_at)}
                </span>
              </div>
              <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                <span className="text-slate-500">Instansi / OPD</span>
                <span className="text-right font-semibold text-slate-900">
                  {receipt.agencyName}
                </span>
              </div>
              <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                <span className="text-slate-500">Tabel DDA</span>
                <span className="text-right font-semibold text-slate-900">
                  [{receipt.tableNo}] {receipt.tableTitle}
                </span>
              </div>
              <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                <span className="text-slate-500">Nama Berkas</span>
                <span className="font-mono-code text-right font-medium text-slate-900">
                  {receipt.submission.file_name}
                </span>
              </div>
              <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                <span className="text-slate-500">PIC / WhatsApp</span>
                <span className="text-right font-medium text-slate-900">
                  {receipt.submission.pic_name} ({receipt.submission.pic_whatsapp})
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Status</span>
                <span className="font-bold text-emerald-700">
                  Diterima &mdash; Menunggu Verifikasi IPDS
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Bukti
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="rounded-lg bg-[#005BAA] px-4 py-1.5 font-semibold text-white hover:bg-[#004889]"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
