"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import {
  detectSheetStructure,
  inspectWorkbook,
  parseSheetWithOptions,
  type InspectedWorkbook,
} from "@/lib/excel-parser";
import { formatNumberID } from "@/lib/constants";
import type { ComparisonResult, ParsedRow, TableSubmission } from "@/types/dda";

interface PreviewCompareResponse {
  hasPrevious: boolean;
  baseYear?: number;
  targetYear?: number;
  comparison?: ComparisonResult | null;
}

interface ExcelUploadModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  mode: "portal" | "admin-manual";
  ddaTableId: string;
  yearId: string;
  accessCode?: string;
  opdSlug?: string;
  defaultPicName?: string;
  defaultPicWhatsapp?: string;
  onUploaded: (result?: {
    submission?: TableSubmission;
    storageWarning?: string | null;
  }) => void;
}

export default function ExcelUploadModal({
  open,
  onClose,
  title,
  subtitle,
  mode,
  ddaTableId,
  yearId,
  accessCode,
  opdSlug,
  defaultPicName = "",
  defaultPicWhatsapp = "",
  onUploaded,
}: ExcelUploadModalProps) {
  const [picName, setPicName] = useState(defaultPicName);
  const [picWhatsapp, setPicWhatsapp] = useState(defaultPicWhatsapp);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [workbook, setWorkbook] = useState<InspectedWorkbook | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>("");
  const [headerRowIndex, setHeaderRowIndex] = useState<number>(0);
  const [rowKeyColIndex, setRowKeyColIndex] = useState<number>(0);
  const [mergeSecondHeader, setMergeSecondHeader] = useState<boolean>(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [previewCompare, setPreviewCompare] =
    useState<PreviewCompareResponse | null>(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  useEffect(() => {
    if (open) {
      setPicName(defaultPicName);
      setPicWhatsapp(defaultPicWhatsapp);
    } else {
      setSelectedFile(null);
      setWorkbook(null);
      setSelectedSheet("");
      setMergeSecondHeader(false);
      setParseError(null);
      setPreviewCompare(null);
    }
  }, [open, defaultPicName, defaultPicWhatsapp]);

  const currentGrid = useMemo(() => {
    if (!workbook || !selectedSheet) return null;
    return workbook.sheets[selectedSheet] ?? null;
  }, [workbook, selectedSheet]);

  const rawHeaderOptions = useMemo(() => {
    if (!currentGrid) return [];
    const row = currentGrid[headerRowIndex] ?? [];
    return row.map((cell, idx) => ({
      idx,
      label:
        cell !== null && cell !== undefined && String(cell).trim() !== ""
          ? String(cell).replace(/\r?\n/g, " ").trim()
          : `Kolom ${idx + 1}`,
    }));
  }, [currentGrid, headerRowIndex]);

  const parsedResult = useMemo(() => {
    if (!currentGrid || currentGrid.length === 0) return null;
    return parseSheetWithOptions(
      currentGrid,
      headerRowIndex,
      rowKeyColIndex,
      mergeSecondHeader
    );
  }, [currentGrid, headerRowIndex, rowKeyColIndex, mergeSecondHeader]);

  // Pratinjau komparasi otomatis terhadap tahun sebelumnya khusus di mode Portal Dinas
  useEffect(() => {
    if (
      !open ||
      mode !== "portal" ||
      !accessCode ||
      !parsedResult ||
      parsedResult.rows.length === 0
    ) {
      setPreviewCompare(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoadingCompare(true);
      try {
        const res = await fetch("/api/portal/preview-compare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: accessCode,
            slug: opdSlug,
            ddaTableId,
            rowKeyColumn: parsedResult.rowKeyColumn,
            parsedHeaders: parsedResult.headers,
            parsedRows: parsedResult.rows,
            thresholdPct: 30,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as PreviewCompareResponse;
        if (!cancelled) setPreviewCompare(data);
      } catch {
        // Abaikan kegagalan pratinjau agar tidak menghambat upload
      } finally {
        if (!cancelled) setLoadingCompare(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, mode, accessCode, opdSlug, ddaTableId, parsedResult]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);

    if (file.size > 15 * 1024 * 1024) {
      setParseError("Ukuran berkas melebihi batas maksimal 15 MB.");
      return;
    }

    setSelectedFile(file);

    try {
      const buffer = await file.arrayBuffer();
      const inspected = inspectWorkbook(buffer);
      if (inspected.sheetNames.length === 0) {
        setParseError("File Excel tidak memiliki sheet yang dapat dibaca.");
        return;
      }

      const firstSheet = inspected.sheetNames[0];
      const grid = inspected.sheets[firstSheet] ?? [];
      const detected = detectSheetStructure(grid);

      setWorkbook(inspected);
      setSelectedSheet(firstSheet);
      setHeaderRowIndex(detected.headerRowIndex);
      setRowKeyColIndex(detected.rowKeyColIndex);
      setMergeSecondHeader(false);
    } catch {
      setParseError(
        "File tidak dapat dibaca. Pastikan formatnya .xlsx, .xls, atau .csv yang valid."
      );
      setWorkbook(null);
    }
  };

  const handleSheetChange = (sheetName: string) => {
    setSelectedSheet(sheetName);
    const grid = workbook?.sheets[sheetName] ?? [];
    const detected = detectSheetStructure(grid);
    setHeaderRowIndex(detected.headerRowIndex);
    setRowKeyColIndex(detected.rowKeyColIndex);
    setMergeSecondHeader(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setParseError(null);

    if (!selectedFile || !parsedResult || parsedResult.rows.length === 0) {
      setParseError("Pilih file Excel dan pastikan pratinjau data sudah terbaca.");
      return;
    }

    if (mode === "portal" && (!picName.trim() || !picWhatsapp.trim())) {
      setParseError("Nama PIC dan Nomor WhatsApp wajib diisi.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("ddaTableId", ddaTableId);
      fd.append("yearId", yearId);
      fd.append("fileName", selectedFile.name);
      fd.append("sheetName", selectedSheet);
      fd.append("rowKeyColumn", parsedResult.rowKeyColumn);
      fd.append("parsedHeaders", JSON.stringify(parsedResult.headers));
      fd.append("parsedRows", JSON.stringify(parsedResult.rows));
      fd.append("file", selectedFile);

      if (mode === "portal") {
        fd.append("code", accessCode ?? "");
        if (opdSlug) fd.append("slug", opdSlug);
        fd.append("picName", picName.trim());
        fd.append("picWhatsapp", picWhatsapp.trim());
      }

      const endpoint =
        mode === "portal" ? "/api/portal/submit" : "/api/admin/compare/upload";
      const res = await fetch(endpoint, { method: "POST", body: fd });
      const data = (await res.json()) as {
        submission?: TableSubmission;
        storageWarning?: string | null;
        error?: string;
      };

      if (!res.ok) {
        setParseError(data.error || "Gagal menyimpan berkas Excel.");
        return;
      }

      onUploaded({
        submission: data.submission,
        storageWarning: data.storageWarning,
      });
      onClose();
    } catch {
      setParseError("Terjadi kesalahan jaringan saat mengirim berkas.");
    } finally {
      setSubmitting(false);
    }
  };

  const previewColumns = parsedResult
    ? parsedResult.headers.filter((h) => h !== parsedResult.rowKeyColumn).slice(0, 6)
    : [];
  const previewRows: ParsedRow[] = parsedResult ? parsedResult.rows.slice(0, 8) : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header Modal */}
        <div className="flex items-start justify-between border-b border-slate-200 bg-[#0F2942] px-5 py-4 text-white">
          <div className="min-w-0 pr-4">
            <h3 className="truncate text-base font-bold">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-sky-200/85">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Input PIC (khusus Portal Dinas) */}
          {mode === "portal" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama PIC Pengisi Data *
                </label>
                <input
                  type="text"
                  required
                  value={picName}
                  onChange={(e) => setPicName(e.target.value)}
                  placeholder="Contoh: Budi Santoso, S.T."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#005BAA] focus:ring-2 focus:ring-[#005BAA]/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nomor WhatsApp PIC *
                </label>
                <input
                  type="tel"
                  required
                  value={picWhatsapp}
                  onChange={(e) => setPicWhatsapp(e.target.value)}
                  placeholder="Contoh: 081229001234"
                  className="font-mono-code w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#005BAA] focus:ring-2 focus:ring-[#005BAA]/15"
                />
              </div>
            </div>
          )}

          {/* Area Upload File */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Pilih File Excel / CSV (.xlsx, .xls, .csv &mdash; maks. 15 MB) *
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-[#005BAA] hover:bg-sky-50/40">
              <FileSpreadsheet className="h-8 w-8 text-[#005BAA]" />
              <span className="mt-2 text-sm font-semibold text-slate-800">
                {selectedFile
                  ? selectedFile.name
                  : "Klik untuk memilih berkas Excel dari komputer Anda"}
              </span>
              <span className="mt-0.5 text-xs text-slate-500">
                Mendukung multi-sheet &amp; otomatis melewati baris kop judul dan
                nomor kolom BPS (-1), (-2)
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          {parseError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {parseError}
            </div>
          )}

          {/* Kontrol Multi-Sheet & Kalibrasi Baris Header / Kolom Patokan */}
          {workbook && currentGrid && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Pilih Sheet ({workbook.sheetNames.length} sheet)
                  </label>
                  <select
                    value={selectedSheet}
                    onChange={(e) => handleSheetChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#005BAA]"
                  >
                    {workbook.sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Baris Header Tabel
                  </label>
                  <select
                    value={headerRowIndex}
                    onChange={(e) => setHeaderRowIndex(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#005BAA]"
                  >
                    {currentGrid.slice(0, 18).map((row, idx) => {
                      const snippet = row
                        .filter(
                          (c) =>
                            c !== null && c !== undefined && String(c).trim() !== ""
                        )
                        .slice(0, 3)
                        .join(" | ")
                        .slice(0, 42);
                      return (
                        <option key={idx} value={idx}>
                          Baris {idx + 1}: {snippet || "(kosong)"}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Kolom Patokan Baris (Kecamatan/Bulan)
                  </label>
                  <select
                    value={rowKeyColIndex}
                    onChange={(e) => setRowKeyColIndex(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#005BAA]"
                  >
                    {rawHeaderOptions.map((opt) => (
                      <option key={opt.idx} value={opt.idx}>
                        Kolom {opt.idx + 1}: {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={mergeSecondHeader}
                    onChange={(e) => setMergeSecondHeader(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#005BAA]"
                  />
                  Gabungkan 2 baris header bertingkat (contoh: Jenis Kelamin &rarr;
                  Laki-laki / Perempuan)
                </label>

                {parsedResult && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {parsedResult.rows.length} baris &amp;{" "}
                      {Math.max(0, parsedResult.headers.length - 1)} kolom
                    </span>
                    {parsedResult.skippedBpsNumberRow && (
                      <span className="rounded-full bg-sky-50 px-2.5 py-1 font-medium text-[#005BAA]">
                        Baris (-1), (-2) dilewati
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Pratinjau Komparasi Otomatis dengan Tahun Sebelumnya (Portal Dinas) */}
              {mode === "portal" && loadingCompare && (
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#005BAA]" />
                  Memeriksa kewajaran angka terhadap data tahun sebelumnya...
                </div>
              )}

              {mode === "portal" &&
                previewCompare?.hasPrevious &&
                previewCompare.comparison && (
                  <div
                    className={`rounded-xl border p-3.5 text-xs ${
                      previewCompare.comparison.summary.anomalyCount > 0 ||
                      previewCompare.comparison.summary.missingDataCount > 0 ||
                      previewCompare.comparison.summary.isCopyPasteSuspected
                        ? "border-amber-200 bg-amber-50/80 text-amber-950"
                        : "border-emerald-200 bg-emerald-50/80 text-emerald-950"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {previewCompare.comparison.summary.anomalyCount > 0 ||
                      previewCompare.comparison.summary.missingDataCount > 0 ||
                      previewCompare.comparison.summary.isCopyPasteSuspected ? (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      )}
                      <div className="space-y-1">
                        <p className="font-bold">
                          Pratinjau Komparasi Otomatis ({previewCompare.baseYear} vs{" "}
                          {previewCompare.targetYear}, toleransi &plusmn;30%):
                        </p>
                        <p>
                          Baris cocok:{" "}
                          <strong>
                            {previewCompare.comparison.summary.matchedRowKeys}
                          </strong>{" "}
                          &middot; Sel Anomali (&gt;30%):{" "}
                          <strong className="text-red-700">
                            {previewCompare.comparison.summary.anomalyCount}
                          </strong>{" "}
                          &middot; Data Kosong/Hilang:{" "}
                          <strong className="text-amber-800">
                            {previewCompare.comparison.summary.missingDataCount}
                          </strong>
                          {previewCompare.comparison.summary.isCopyPasteSuspected && (
                            <span className="ml-1.5 inline-block rounded bg-orange-200/80 px-1.5 py-0.5 font-bold text-orange-950">
                              Indikasi Copy-Paste (
                              {previewCompare.comparison.summary.identicalPct}% sama)
                            </span>
                          )}
                        </p>
                        {(previewCompare.comparison.summary.anomalyCount > 0 ||
                          previewCompare.comparison.summary.missingDataCount > 0) && (
                          <p className="text-[11px] opacity-85">
                            Mohon periksa kembali apakah lonjakan/kekosongan angka sudah
                            sesuai fakta lapangan sebelum menekan tombol Kirim.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

              {/* Pratinjau Tabel Data Terbaca */}
              {parsedResult && previewRows.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 bg-slate-100/70 px-3 py-2 text-[11px] font-semibold text-slate-600">
                    Pratinjau Data Terbaca (menampilkan {previewRows.length} dari{" "}
                    {parsedResult.rows.length} baris)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                          <th className="px-3 py-2 font-semibold">
                            {parsedResult.rowKeyColumn}
                          </th>
                          <th className="px-3 py-2 font-semibold text-slate-500">
                            Kunci Normalisasi
                          </th>
                          {previewColumns.map((col) => (
                            <th key={col} className="px-3 py-2 text-right font-semibold">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewRows.map((row) => (
                          <tr key={row.key} className="hover:bg-slate-50">
                            <td className="px-3 py-1.5 font-medium text-slate-900">
                              {row.raw_key}
                            </td>
                            <td className="font-mono-code px-3 py-1.5 text-[11px] text-slate-500">
                              {row.key}
                            </td>
                            {previewColumns.map((col) => {
                              const val = row.values[col];
                              return (
                                <td
                                  key={col}
                                  className="tabular-nums px-3 py-1.5 text-right text-slate-700"
                                >
                                  {typeof val === "number"
                                    ? formatNumberID(val)
                                    : val ?? "—"}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Aksi */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !parsedResult || parsedResult.rows.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#005BAA] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#004889] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan Berkas...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Kirim &amp; Simpan Data
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
