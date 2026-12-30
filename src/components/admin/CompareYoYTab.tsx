"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import { formatDateTimeID, formatNumberID, formatPctID } from "@/lib/constants";
import { exportComparisonExcel } from "@/lib/excel-export";
import {
  detectSheetStructure,
  inspectWorkbook,
  parseSheetWithOptions,
  type InspectedWorkbook,
  type ParsedSheetResult,
} from "@/lib/excel-parser";
import {
  compareTables,
  type ComparableSubmissionInput,
} from "@/lib/yoy-comparator";
import ExcelUploadModal from "@/components/portal/ExcelUploadModal";
import { useToast } from "@/components/ui/ToastProvider";
import type { ComparisonStatus, DdaYear, TableSubmission } from "@/types/dda";

interface CatalogEntry {
  no_tabel: string;
  bab: number;
  judul: string;
  opd_name: string;
  hasBaseSub: boolean;
  hasTargetSub: boolean;
  baseTableId: string | null;
  targetTableId: string | null;
}

interface CompareApiPayload {
  years: DdaYear[];
  baseYear: DdaYear | null;
  targetYear: DdaYear | null;
  catalog: CatalogEntry[];
  selectedNoTabel: string;
  selectedEntry: CatalogEntry | null;
  baseSubmission: TableSubmission | null;
  targetSubmission: TableSubmission | null;
}

interface QuickFileState {
  fileName: string;
  workbook: InspectedWorkbook;
  sheetName: string;
  headerRowIndex: number;
  rowKeyColIndex: number;
  mergeSecondHeader: boolean;
  parsed: ParsedSheetResult;
}

type CompareMode = "table" | "quick";
type SortMode = "original" | "pct_desc" | "diff_desc";

const ALLOWED_EXTENSIONS = [".xlsx", ".xls", ".csv"];

function extractYearHint(fileName: string, fallback: number): number {
  const match = fileName.match(/\b(20\d{2})\b/);
  return match ? Number(match[1]) : fallback;
}

function StatusBadge({ status }: { status: ComparisonStatus }) {
  switch (status) {
    case "ANOMALY_HIGH":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
          <TrendingUp className="h-3 w-3" />
          Anomali Naik
        </span>
      );
    case "ANOMALY_LOW":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
          <TrendingDown className="h-3 w-3" />
          Anomali Turun
        </span>
      );
    case "MISSING_DATA":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
          <AlertTriangle className="h-3 w-3" />
          Data Kosong/Hilang
        </span>
      );
    case "IDENTICAL_COPY":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-900">
          <Copy className="h-3 w-3" />
          Indikasi Copy-Paste
        </span>
      );
    case "NEW_ROW":
      return (
        <span className="inline-flex items-center rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
          Baris Baru
        </span>
      );
    case "REMOVED_ROW":
      return (
        <span className="inline-flex items-center rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          Baris Hilang
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
          <CheckCircle2 className="h-3 w-3" />
          Normal
        </span>
      );
  }
}

function QuickUploadCard({
  title,
  accentClass,
  placeholder,
  fileState,
  onLoadFile,
  onChangeSheet,
  onUpdateParse,
  onClear,
}: {
  title: string;
  accentClass: string;
  placeholder: string;
  fileState: QuickFileState | null;
  onLoadFile: (file: File) => void;
  onChangeSheet: (sheetName: string) => void;
  onUpdateParse: (patch: {
    headerRowIndex?: number;
    rowKeyColIndex?: number;
    mergeSecondHeader?: boolean;
  }) => void;
  onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showConfig, setShowConfig] = useState(false);

  const grid = fileState
    ? fileState.workbook.sheets[fileState.sheetName] ?? []
    : [];
  const maxHeaderRow = Math.min(20, Math.max(0, grid.length - 1));

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const f = e.dataTransfer.files?.[0];
        if (f) onLoadFile(f);
      }}
      className={`rounded-xl border p-3.5 text-xs transition-colors ${
        dragging
          ? "border-[#005BAA] bg-sky-50/70"
          : "border-slate-200 bg-slate-50/50"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onLoadFile(f);
          e.target.value = "";
        }}
        className="hidden"
      />

      <div className="mb-2 flex items-center justify-between gap-2">
        <span className={`font-bold ${accentClass}`}>{title}</span>
        {fileState && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                showConfig
                  ? "border-[#005BAA] bg-sky-50 text-[#005BAA]"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              }`}
            >
              Atur Header
            </button>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-[#005BAA] hover:text-[#005BAA]"
            >
              Ganti
            </button>
            <button
              type="button"
              onClick={() => {
                setShowConfig(false);
                onClear();
              }}
              aria-label={`Hapus ${title}`}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {!fileState ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3.5 py-2.5 text-left text-xs text-slate-600 hover:border-[#005BAA] hover:text-[#005BAA]"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Upload className="h-4 w-4 shrink-0 text-[#005BAA]" />
            <span className="truncate font-semibold">{placeholder}</span>
          </span>
          <span className="shrink-0 text-[11px] text-slate-400">
            .xlsx / .xls / .csv
          </span>
        </button>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="font-mono-code flex items-center gap-1.5 truncate font-semibold text-slate-900">
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="truncate">{fileState.fileName}</span>
              </p>
              <p className="text-[11px] text-slate-500">
                {fileState.parsed.rows.length} baris terbaca &middot; Patokan:{" "}
                <strong>{fileState.parsed.rowKeyColumn}</strong>
              </p>
            </div>

            {fileState.workbook.sheetNames.length > 1 && (
              <select
                value={fileState.sheetName}
                onChange={(e) => onChangeSheet(e.target.value)}
                aria-label={`Pilih sheet ${title}`}
                className="max-w-[160px] rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800 outline-none focus:border-[#005BAA]"
              >
                {fileState.workbook.sheetNames.map((sn) => (
                  <option key={sn} value={sn}>
                    Sheet: {sn}
                  </option>
                ))}
              </select>
            )}
          </div>

          {showConfig && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px]">
              <label className="flex items-center gap-1.5">
                <span className="text-slate-500">Baris Header:</span>
                <select
                  value={fileState.headerRowIndex}
                  onChange={(e) =>
                    onUpdateParse({ headerRowIndex: Number(e.target.value) })
                  }
                  className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-semibold outline-none"
                >
                  {Array.from({ length: maxHeaderRow + 1 }, (_, i) => (
                    <option key={i} value={i}>
                      Baris {i + 1}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1.5">
                <span className="text-slate-500">Kolom Patokan:</span>
                <select
                  value={fileState.rowKeyColIndex}
                  onChange={(e) =>
                    onUpdateParse({ rowKeyColIndex: Number(e.target.value) })
                  }
                  className="max-w-[150px] rounded border border-slate-300 bg-white px-1.5 py-0.5 font-semibold outline-none"
                >
                  {fileState.parsed.headers.map((h, idx) => (
                    <option key={`${h}_${idx}`} value={idx}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex cursor-pointer items-center gap-1.5 select-none">
                <input
                  type="checkbox"
                  checked={fileState.mergeSecondHeader}
                  onChange={(e) =>
                    onUpdateParse({ mergeSecondHeader: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#005BAA]"
                />
                <span className="font-medium text-slate-700">Header 2 baris</span>
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function CompareYoYTab({
  initialNoTabel = "",
  jumpSeq = 0,
}: {
  initialNoTabel?: string;
  jumpSeq?: number;
}) {
  const toast = useToast();

  const [mode, setMode] = useState<CompareMode>("table");
  const [payload, setPayload] = useState<CompareApiPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tableSearch, setTableSearch] = useState("");
  const [selectedNoTabel, setSelectedNoTabel] = useState(initialNoTabel);
  const [baseYearId, setBaseYearId] = useState("");
  const [targetYearId, setTargetYearId] = useState("");
  const [selectedColumn, setSelectedColumn] = useState("ALL");
  const [thresholdPct, setThresholdPct] = useState(30);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("original");

  const [manualUploadSide, setManualUploadSide] = useState<
    "base" | "target" | null
  >(null);

  // Mode Bandingkan Cepat (2 File Excel instan di browser)
  const [quickBase, setQuickBase] = useState<QuickFileState | null>(null);
  const [quickTarget, setQuickTarget] = useState<QuickFileState | null>(null);

  const loadComparison = useCallback(
    async (opts?: { noTabel?: string; baseId?: string; targetId?: string }) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (opts?.noTabel) params.set("noTabel", opts.noTabel);
        if (opts?.baseId) params.set("baseYearId", opts.baseId);
        if (opts?.targetId) params.set("targetYearId", opts.targetId);

        const res = await fetch(`/api/admin/compare?${params.toString()}`);
        const data = (await res.json()) as CompareApiPayload & { error?: string };
        if (!res.ok) {
          toast.error("Gagal memuat data komparasi", data.error);
          return;
        }
        setPayload(data);
        setSelectedNoTabel(data.selectedNoTabel);
        setBaseYearId(data.baseYear?.id ?? "");
        setTargetYearId(data.targetYear?.id ?? "");
        setSelectedColumn("ALL");
      } catch {
        toast.error("Gagal menghubungi server untuk komparasi YoY.");
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (jumpSeq > 0 && initialNoTabel) {
      setMode("table");
    }
    void loadComparison({ noTabel: initialNoTabel || undefined });
  }, [initialNoTabel, jumpSeq, loadComparison]);

  const handleLoadQuickFile = async (side: "base" | "target", file: File) => {
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      toast.error(
        "Format file tidak didukung",
        "Gunakan berkas Excel (.xlsx, .xls) atau .csv."
      );
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const workbook = inspectWorkbook(buffer);
      const firstSheet = workbook.sheetNames[0];
      if (!firstSheet) {
        toast.error("File Excel kosong", "Tidak ditemukan sheet di dalam berkas.");
        return;
      }
      const grid = workbook.sheets[firstSheet] ?? [];
      const detected = detectSheetStructure(grid);
      const parsed = parseSheetWithOptions(
        grid,
        detected.headerRowIndex,
        detected.rowKeyColIndex,
        false
      );

      const nextState: QuickFileState = {
        fileName: file.name,
        workbook,
        sheetName: firstSheet,
        headerRowIndex: parsed.headerRowIndex,
        rowKeyColIndex: parsed.rowKeyColIndex,
        mergeSecondHeader: false,
        parsed,
      };

      if (side === "base") {
        setQuickBase(nextState);
      } else {
        setQuickTarget(nextState);
      }
      setSelectedColumn("ALL");
    } catch {
      toast.error(
        "Gagal membaca file Excel",
        "Pastikan file tidak rusak atau terproteksi kata sandi."
      );
    }
  };

  const handleChangeQuickSheet = (side: "base" | "target", sheetName: string) => {
    const setter = side === "base" ? setQuickBase : setQuickTarget;
    setter((prev) => {
      if (!prev) return prev;
      const grid = prev.workbook.sheets[sheetName] ?? [];
      const detected = detectSheetStructure(grid);
      const parsed = parseSheetWithOptions(
        grid,
        detected.headerRowIndex,
        detected.rowKeyColIndex,
        false
      );
      return {
        ...prev,
        sheetName,
        headerRowIndex: parsed.headerRowIndex,
        rowKeyColIndex: parsed.rowKeyColIndex,
        mergeSecondHeader: false,
        parsed,
      };
    });
    setSelectedColumn("ALL");
  };

  const handleUpdateQuickParse = (
    side: "base" | "target",
    patch: {
      headerRowIndex?: number;
      rowKeyColIndex?: number;
      mergeSecondHeader?: boolean;
    }
  ) => {
    const setter = side === "base" ? setQuickBase : setQuickTarget;
    setter((prev) => {
      if (!prev) return prev;
      const nextHeaderRow = patch.headerRowIndex ?? prev.headerRowIndex;
      const nextKeyCol = patch.rowKeyColIndex ?? prev.rowKeyColIndex;
      const nextMerge = patch.mergeSecondHeader ?? prev.mergeSecondHeader;
      const grid = prev.workbook.sheets[prev.sheetName] ?? [];
      const parsed = parseSheetWithOptions(
        grid,
        nextHeaderRow,
        nextKeyCol,
        nextMerge
      );
      return {
        ...prev,
        headerRowIndex: parsed.headerRowIndex,
        rowKeyColIndex: parsed.rowKeyColIndex,
        mergeSecondHeader: nextMerge,
        parsed,
      };
    });
    setSelectedColumn("ALL");
  };

  const filteredCatalog = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const list = payload?.catalog ?? [];
    if (!q) return list;
    return list.filter((c) =>
      `${c.no_tabel} ${c.judul} ${c.opd_name}`.toLowerCase().includes(q)
    );
  }, [payload, tableSearch]);

  const activeBaseSub: ComparableSubmissionInput | null = useMemo(() => {
    if (mode === "quick") {
      if (!quickBase) return null;
      return {
        parsed_headers: quickBase.parsed.headers,
        parsed_rows: quickBase.parsed.rows,
        row_key_column: quickBase.parsed.rowKeyColumn,
      };
    }
    return payload?.baseSubmission ?? null;
  }, [mode, quickBase, payload?.baseSubmission]);

  const activeTargetSub: ComparableSubmissionInput | null = useMemo(() => {
    if (mode === "quick") {
      if (!quickTarget) return null;
      return {
        parsed_headers: quickTarget.parsed.headers,
        parsed_rows: quickTarget.parsed.rows,
        row_key_column: quickTarget.parsed.rowKeyColumn,
      };
    }
    return payload?.targetSubmission ?? null;
  }, [mode, quickTarget, payload?.targetSubmission]);

  // Kalkulasi real-time tanpa reload saat slider thresholdPct berubah
  const comparison = useMemo(() => {
    if (!activeBaseSub || !activeTargetSub) return null;
    return compareTables(activeBaseSub, activeTargetSub, thresholdPct);
  }, [activeBaseSub, activeTargetSub, thresholdPct]);

  const visibleRows = useMemo(() => {
    if (!comparison) return [];
    const list = comparison.rows.filter((r) => {
      if (selectedColumn !== "ALL" && r.columnKey !== selectedColumn)
        return false;
      if (onlyIssues && r.status === "NORMAL") return false;
      return true;
    });

    if (sortMode === "pct_desc") {
      return [...list].sort(
        (a, b) => Math.abs(b.pctChange ?? -1) - Math.abs(a.pctChange ?? -1)
      );
    }
    if (sortMode === "diff_desc") {
      return [...list].sort(
        (a, b) => Math.abs(b.diff ?? -1) - Math.abs(a.diff ?? -1)
      );
    }
    return list;
  }, [comparison, selectedColumn, onlyIssues, sortMode]);

  const manualUploadMeta = useMemo(() => {
    if (!manualUploadSide || !payload?.selectedEntry) return null;
    if (
      manualUploadSide === "base" &&
      payload.selectedEntry.baseTableId &&
      payload.baseYear
    ) {
      return {
        ddaTableId: payload.selectedEntry.baseTableId,
        yearId: payload.baseYear.id,
        yearNum: payload.baseYear.year,
      };
    }
    if (
      manualUploadSide === "target" &&
      payload.selectedEntry.targetTableId &&
      payload.targetYear
    ) {
      return {
        ddaTableId: payload.selectedEntry.targetTableId,
        yearId: payload.targetYear.id,
        yearNum: payload.targetYear.year,
      };
    }
    return null;
  }, [manualUploadSide, payload]);

  const baseYearLabel =
    mode === "quick"
      ? quickBase
        ? String(
            extractYearHint(quickBase.fileName, new Date().getFullYear() - 1)
          )
        : "Tahun Lama"
      : String(payload?.baseYear?.year ?? "A");

  const targetYearLabel =
    mode === "quick"
      ? quickTarget
        ? String(extractYearHint(quickTarget.fileName, new Date().getFullYear()))
        : "Tahun Baru"
      : String(payload?.targetYear?.year ?? "B");

  const handleExport = () => {
    if (!comparison) return;
    if (mode === "quick" && quickBase && quickTarget) {
      const nowY = new Date().getFullYear();
      exportComparisonExcel(comparison, {
        noTabel: "Cepat",
        judul: `${quickBase.fileName} vs ${quickTarget.fileName}`,
        baseYear: extractYearHint(quickBase.fileName, nowY - 1),
        targetYear: extractYearHint(quickTarget.fileName, nowY),
        selectedColumn,
      });
      toast.success(
        "Hasil Bandingkan Cepat diekspor ke .xlsx",
        "Siap digunakan sebagai bahan konfirmasi desk FGD."
      );
      return;
    }
    if (!payload?.baseYear || !payload?.targetYear || !payload.selectedEntry)
      return;
    exportComparisonExcel(comparison, {
      noTabel: payload.selectedEntry.no_tabel,
      judul: payload.selectedEntry.judul,
      baseYear: payload.baseYear.year,
      targetYear: payload.targetYear.year,
      selectedColumn,
    });
    toast.success(
      "Hasil Perbandingan YoY diekspor ke .xlsx",
      "Siap digunakan sebagai bahan konfirmasi desk FGD."
    );
  };

  if (mode === "table" && loading && !payload) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#005BAA]" />
        Memuat mesin komparasi YoY...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Panel Kontrol Pemilihan Mode, Tabel, Tahun & Ambang Batas Anomali */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        {/* Baris Switch Mode: Dari Daftar Tabel vs Bandingkan Cepat (2 File) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode("table");
                setSelectedColumn("ALL");
              }}
              className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${
                mode === "table"
                  ? "bg-white text-[#0F2942] shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Dari Daftar Tabel
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("quick");
                setSelectedColumn("ALL");
              }}
              className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${
                mode === "quick"
                  ? "bg-[#005BAA] text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Bandingkan Cepat (2 File)
            </button>
          </div>

          {mode === "quick" && (quickBase || quickTarget) && (
            <button
              type="button"
              onClick={() => {
                setQuickBase(null);
                setQuickTarget(null);
                setSelectedColumn("ALL");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-slate-300 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Kedua File
            </button>
          )}
        </div>

        {/* Kontrol Input Sesuai Mode */}
        {mode === "table" ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Pencarian & Pilih Tabel DDA */}
            <div className="space-y-1.5 lg:col-span-5">
              <label className="block text-xs font-semibold text-slate-700">
                Pilih Tabel DDA untuk Dibandingkan
              </label>
              <div className="flex gap-2">
                <div className="relative w-40 shrink-0">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Cari no/judul..."
                    className="w-full rounded-lg border border-slate-300 py-2 pr-2 pl-8 text-xs outline-none focus:border-[#005BAA]"
                  />
                </div>
                <select
                  value={selectedNoTabel}
                  onChange={(e) =>
                    void loadComparison({
                      noTabel: e.target.value,
                      baseId: baseYearId,
                      targetId: targetYearId,
                    })
                  }
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-[#005BAA]"
                >
                  {filteredCatalog.map((item) => (
                    <option key={item.no_tabel} value={item.no_tabel}>
                      [{item.no_tabel}] {item.judul.slice(0, 62)}{" "}
                      {item.hasBaseSub && item.hasTargetSub
                        ? "★ (Siap Bandingkan)"
                        : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tahun Acuan (A) */}
            <div className="space-y-1.5 lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Tahun Acuan (A)
              </label>
              <select
                value={baseYearId}
                onChange={(e) =>
                  void loadComparison({
                    noTabel: selectedNoTabel,
                    baseId: e.target.value,
                    targetId: targetYearId,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-[#005BAA]"
              >
                {(payload?.years ?? []).map((y) => (
                  <option key={y.id} value={y.id}>
                    Tahun {y.year}
                  </option>
                ))}
              </select>
            </div>

            {/* Tahun Pembanding (B) */}
            <div className="space-y-1.5 lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Tahun Pembanding (B)
              </label>
              <select
                value={targetYearId}
                onChange={(e) =>
                  void loadComparison({
                    noTabel: selectedNoTabel,
                    baseId: baseYearId,
                    targetId: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-[#005BAA]"
              >
                {(payload?.years ?? []).map((y) => (
                  <option key={y.id} value={y.id}>
                    Tahun {y.year}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter Kolom Angka */}
            <div className="space-y-1.5 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700">
                Kolom Angka yang Ditampilkan
              </label>
              <select
                value={selectedColumn}
                onChange={(e) => setSelectedColumn(e.target.value)}
                disabled={!comparison}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#005BAA] disabled:bg-slate-100"
              >
                <option value="ALL">
                  Semua Kolom Cocok ({comparison?.matchedColumns.length ?? 0})
                </option>
                {(comparison?.matchedColumns ?? []).map((col) => (
                  <option key={col.columnKey} value={col.columnKey}>
                    {col.displayColumn} (Anomali: {col.anomalyCount})
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          /* Mode Bandingkan Cepat (2 File Excel Instan di Browser) */
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <QuickUploadCard
                title="1. BERKAS EXCEL TAHUN LAMA (ACUAN)"
                accentClass="text-slate-600"
                placeholder="Pilih atau seret file Excel tahun lama..."
                fileState={quickBase}
                onLoadFile={(f) => void handleLoadQuickFile("base", f)}
                onChangeSheet={(sn) => handleChangeQuickSheet("base", sn)}
                onUpdateParse={(p) => handleUpdateQuickParse("base", p)}
                onClear={() => setQuickBase(null)}
              />
              <QuickUploadCard
                title="2. BERKAS EXCEL TAHUN BARU (PEMBANDING)"
                accentClass="text-[#005BAA]"
                placeholder="Pilih atau seret file Excel tahun baru..."
                fileState={quickTarget}
                onLoadFile={(f) => void handleLoadQuickFile("target", f)}
                onChangeSheet={(sn) => handleChangeQuickSheet("target", sn)}
                onUpdateParse={(p) => handleUpdateQuickParse("target", p)}
                onClear={() => setQuickTarget(null)}
              />
            </div>

            {comparison && comparison.matchedColumns.length > 1 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-600">
                  Filter Kolom Angka:
                </span>
                <select
                  value={selectedColumn}
                  onChange={(e) => setSelectedColumn(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#005BAA]"
                >
                  <option value="ALL">
                    Semua Kolom Cocok ({comparison.matchedColumns.length})
                  </option>
                  {comparison.matchedColumns.map((col) => (
                    <option key={col.columnKey} value={col.columnKey}>
                      {col.displayColumn} (Anomali: {col.anomalyCount})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Baris Slider Ambang Batas Anomali (%) + Urutkan + Tombol Aksi */}
        <div className="flex flex-col justify-between gap-4 border-t border-slate-100 pt-4 xl:flex-row xl:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <SlidersHorizontal className="h-4 w-4 text-[#005BAA]" />
              <span>Ambang Anomali:</span>
            </div>
            <input
              type="range"
              min={5}
              max={200}
              step={5}
              value={thresholdPct}
              onChange={(e) => setThresholdPct(Number(e.target.value))}
              aria-label="Slider ambang batas anomali persen"
              className="h-1.5 w-36 cursor-pointer accent-[#005BAA]"
            />
            <div className="flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1">
              <input
                type="number"
                min={1}
                max={1000}
                value={thresholdPct}
                onChange={(e) =>
                  setThresholdPct(Math.max(1, Number(e.target.value) || 1))
                }
                aria-label="Input ambang batas anomali persen"
                className="font-mono-code w-12 bg-transparent text-right text-xs font-bold text-slate-900 outline-none"
              />
              <span className="text-xs font-bold text-slate-500">%</span>
            </div>

            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Urutkan hasil perbandingan"
                className="bg-transparent text-xs font-semibold text-slate-700 outline-none"
              >
                <option value="original">Urutan Baris Asli</option>
                <option value="pct_desc">% Perubahan Terbesar</option>
                <option value="diff_desc">Selisih Absolut Terbesar</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 select-none">
              <input
                type="checkbox"
                checked={onlyIssues}
                onChange={(e) => setOnlyIssues(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#005BAA]"
              />
              Anomali &amp; Masalah Saja
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === "table" &&
              payload?.selectedEntry?.baseTableId &&
              payload.baseYear && (
                <button
                  type="button"
                  onClick={() => setManualUploadSide("base")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#005BAA] hover:text-[#005BAA]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Excel {payload.baseYear.year}
                </button>
              )}
            {mode === "table" &&
              payload?.selectedEntry?.targetTableId &&
              payload.targetYear && (
                <button
                  type="button"
                  onClick={() => setManualUploadSide("target")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#005BAA] hover:text-[#005BAA]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Excel {payload.targetYear.year}
                </button>
              )}
            <button
              type="button"
              disabled={!comparison}
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#005BAA] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#004889] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor Hasil (.xlsx)
            </button>
          </div>
        </div>
      </section>

      {/* Info Sumber Berkas Kedua Tahun + Tombol Unduh File Asli (Mode Daftar Tabel) */}
      {mode === "table" && payload?.selectedEntry && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
            <div className="min-w-0">
              <span className="font-bold text-slate-500">
                BERKAS TAHUN ACUAN ({payload.baseYear?.year ?? "—"})
              </span>
              {payload.baseSubmission ? (
                <>
                  <p className="font-mono-code mt-0.5 truncate font-semibold text-slate-900">
                    {payload.baseSubmission.file_name} (Sheet:{" "}
                    {payload.baseSubmission.sheet_name || "-"})
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {formatDateTimeID(payload.baseSubmission.uploaded_at)}
                  </p>
                </>
              ) : (
                <p className="mt-0.5 text-amber-700">
                  Belum ada file unggahan untuk tahun ini
                </p>
              )}
            </div>
            {payload.baseSubmission && (
              <a
                href={`/api/admin/submissions/${payload.baseSubmission.id}/download`}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-[#005BAA] hover:text-[#005BAA]"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh Asli
              </a>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
            <div className="min-w-0">
              <span className="font-bold text-[#005BAA]">
                BERKAS TAHUN PEMBANDING ({payload.targetYear?.year ?? "—"})
              </span>
              {payload.targetSubmission ? (
                <>
                  <p className="font-mono-code mt-0.5 truncate font-semibold text-slate-900">
                    {payload.targetSubmission.file_name} (Sheet:{" "}
                    {payload.targetSubmission.sheet_name || "-"})
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {formatDateTimeID(payload.targetSubmission.uploaded_at)}
                  </p>
                </>
              ) : (
                <p className="mt-0.5 text-amber-700">
                  Belum ada file unggahan untuk tahun ini
                </p>
              )}
            </div>
            {payload.targetSubmission && (
              <a
                href={`/api/admin/submissions/${payload.targetSubmission.id}/download`}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-[#005BAA] hover:text-[#005BAA]"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh Asli
              </a>
            )}
          </div>
        </div>
      )}

      {/* Ringkasan & Hasil Komparasi */}
      {!comparison ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <FileSpreadsheet className="mx-auto h-9 w-9 text-slate-400" />
          {mode === "quick" ? (
            <>
              <p className="mt-3 text-sm font-bold text-slate-800">
                Masukkan Kedua File Excel untuk Membandingkan Secara Instan
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Seret atau pilih file Excel tahun lama dan tahun baru di kotak
                atas. Komparasi langsung berjalan di browser tanpa harus memilih
                nomor tabel atau menyimpan ke database.
              </p>
            </>
          ) : (
            <>
              <p className="mt-3 text-sm font-bold text-slate-800">
                Data Kedua Tahun Belum Lengkap untuk Tabel {selectedNoTabel}
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Unggah file Excel tahun {payload?.baseYear?.year} dan{" "}
                {payload?.targetYear?.year} melalui Portal Dinas, tombol{" "}
                <strong>Upload Excel</strong> di atas, atau beralih ke mode{" "}
                <strong>Bandingkan Cepat (2 File)</strong>.
              </p>
            </>
          )}
        </div>
      ) : (
        <>
          {/* 4 Kartu Ringkasan Komparasi */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Total Baris Cocok
              </p>
              <p className="tabular-nums mt-1 text-xl font-extrabold text-slate-900">
                {comparison.summary.matchedRowKeys}
              </p>
              <p className="text-[11px] text-slate-400">
                Baru: {comparison.summary.newRowsCount} &middot; Hilang:{" "}
                {comparison.summary.removedRowsCount}
              </p>
            </div>

            <div className="rounded-xl border border-red-200 bg-red-50/50 p-3.5">
              <p className="text-[11px] font-semibold text-red-700">
                Sel Anomali (&gt; {thresholdPct}%)
              </p>
              <p className="tabular-nums mt-1 text-xl font-extrabold text-red-700">
                {comparison.summary.anomalyCount}
              </p>
              <p className="text-[11px] text-red-600/80">
                Naik: {comparison.summary.anomalyHighCount} &middot; Turun:{" "}
                {comparison.summary.anomalyLowCount}
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
              <p className="text-[11px] font-semibold text-amber-800">
                Data Kosong / Hilang
              </p>
              <p className="tabular-nums mt-1 text-xl font-extrabold text-amber-900">
                {comparison.summary.missingDataCount}
              </p>
              <p className="text-[11px] text-amber-700">
                Tahun lama terisi, tahun baru 0/kosong
              </p>
            </div>

            <div
              className={`rounded-xl border p-3.5 ${
                comparison.summary.isCopyPasteSuspected
                  ? "border-orange-300 bg-orange-50"
                  : "border-emerald-200 bg-emerald-50/50"
              }`}
            >
              <p
                className={`text-[11px] font-semibold ${
                  comparison.summary.isCopyPasteSuspected
                    ? "text-orange-900"
                    : "text-emerald-800"
                }`}
              >
                Indikasi Copy-Paste
              </p>
              <p
                className={`tabular-nums mt-1 text-xl font-extrabold ${
                  comparison.summary.isCopyPasteSuspected
                    ? "text-orange-900"
                    : "text-emerald-700"
                }`}
              >
                {comparison.summary.isCopyPasteSuspected ? "TERDETEKSI" : "Aman"}
              </p>
              <p
                className={`text-[11px] ${
                  comparison.summary.isCopyPasteSuspected
                    ? "text-orange-800"
                    : "text-emerald-700"
                }`}
              >
                {comparison.summary.identicalPct}% sel angka identik
              </p>
            </div>
          </div>

          {/* Banner Peringatan Copy-Paste (>= 90% identik) */}
          {comparison.summary.isCopyPasteSuspected && (
            <div className="flex items-start gap-3 rounded-xl border border-orange-300 bg-orange-50 px-4 py-3.5 text-xs text-orange-950">
              <Copy className="mt-0.5 h-4 w-4 shrink-0 text-orange-700" />
              <div>
                <p className="font-bold">
                  Peringatan Indikasi Copy-Paste Data Tahun Sebelumnya!
                </p>
                <p className="mt-0.5 leading-relaxed">
                  Sebanyak <strong>{comparison.summary.identicalPct}%</strong>{" "}
                  angka pembanding persis sama 100% dengan tahun {baseYearLabel}
                  {comparison.summary.copyPasteColumns.length > 0 && (
                    <>
                      {" "}
                      (kolom:{" "}
                      <strong>
                        {comparison.summary.copyPasteColumns.join(", ")}
                      </strong>
                      )
                    </>
                  )}
                  . Mohon konfirmasi kepada PIC Dinas saat FGD apakah data memang
                  tetap (misal masa jabatan DPRD) atau keliru mengunggah file
                  lama.
                </p>
              </div>
            </div>
          )}

          {/* Tabel Perbandingan Side-by-Side */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs">
              <div>
                {mode === "quick" ? (
                  <>
                    <span className="font-bold text-[#005BAA]">
                      Bandingkan Cepat
                    </span>{" "}
                    &mdash;{" "}
                    <span className="font-mono-code font-semibold text-slate-800">
                      {quickBase?.fileName} vs {quickTarget?.fileName}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-mono-code font-bold text-[#005BAA]">
                      Tabel {payload?.selectedEntry?.no_tabel}
                    </span>{" "}
                    &mdash;{" "}
                    <span className="font-semibold text-slate-900">
                      {payload?.selectedEntry?.judul}
                    </span>
                  </>
                )}
              </div>
              <span className="text-slate-500">
                Menampilkan <strong>{visibleRows.length}</strong> sel perbandingan
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-3 font-semibold">
                      Baris (Kecamatan / Bulan / Kategori)
                    </th>
                    <th className="px-4 py-3 font-semibold">Kolom</th>
                    <th className="px-4 py-3 text-right font-semibold">
                      Nilai {baseYearLabel}
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      Nilai {targetYearLabel}
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      Selisih
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      Perubahan (%)
                    </th>
                    <th className="w-44 px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-sm text-slate-400"
                      >
                        {comparison.rows.length === 0
                          ? "Tidak ditemukan kolom angka yang cocok antara kedua file. Coba klik 'Atur Header' jika baris header berbeda."
                          : "Tidak ada anomali atau masalah pada filter ini."}
                      </td>
                    </tr>
                  ) : (
                    visibleRows.map((row, idx) => {
                      const rowBg =
                        row.status === "ANOMALY_HIGH" ||
                        row.status === "ANOMALY_LOW"
                          ? "bg-red-50/40"
                          : row.status === "MISSING_DATA"
                            ? "bg-amber-50/50"
                            : row.status === "IDENTICAL_COPY"
                              ? "bg-orange-50/40"
                              : "";
                      return (
                        <tr
                          key={`${row.rowKey}_${row.columnKey}_${idx}`}
                          className={`hover:bg-slate-50 ${rowBg}`}
                        >
                          <td className="px-4 py-2.5">
                            <p className="font-semibold text-slate-900">
                              {row.displayKey}
                            </p>
                            {row.baseRawKey &&
                              row.targetRawKey &&
                              row.baseRawKey !== row.targetRawKey && (
                                <p className="font-mono-code text-[10px] text-slate-400">
                                  {row.baseRawKey} &harr; {row.targetRawKey}
                                </p>
                              )}
                          </td>
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-slate-700">
                              {row.displayColumn}
                            </p>
                            {row.baseColumnName &&
                              row.targetColumnName &&
                              row.baseColumnName !== row.targetColumnName && (
                                <p className="text-[10px] text-slate-400">
                                  Cocok dgn: {row.targetColumnName}
                                </p>
                              )}
                          </td>
                          <td className="tabular-nums px-4 py-2.5 text-right font-medium text-slate-700">
                            {formatNumberID(row.valOld)}
                          </td>
                          <td className="tabular-nums px-4 py-2.5 text-right font-bold text-slate-900">
                            {formatNumberID(row.valNew)}
                          </td>
                          <td
                            className={`tabular-nums px-4 py-2.5 text-right font-semibold ${
                              row.diff === null
                                ? "text-slate-400"
                                : row.diff > 0
                                  ? "text-emerald-700"
                                  : row.diff < 0
                                    ? "text-red-700"
                                    : "text-slate-500"
                            }`}
                          >
                            {row.diff !== null
                              ? `${row.diff > 0 ? "+" : ""}${formatNumberID(row.diff)}`
                              : "—"}
                          </td>
                          <td
                            className={`tabular-nums px-4 py-2.5 text-right font-bold ${
                              row.status === "ANOMALY_HIGH" ||
                              row.status === "ANOMALY_LOW"
                                ? "text-red-700"
                                : row.status === "MISSING_DATA"
                                  ? "text-amber-800"
                                  : "text-slate-700"
                            }`}
                          >
                            {formatPctID(row.pctChange)}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={row.status} />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Modal Upload Excel Pembanding Manual oleh Admin IPDS */}
      {manualUploadMeta && payload?.selectedEntry && (
        <ExcelUploadModal
          open={Boolean(manualUploadSide)}
          onClose={() => setManualUploadSide(null)}
          title={`Upload Manual Excel — Tabel ${payload.selectedEntry.no_tabel} (${manualUploadMeta.yearNum})`}
          subtitle={payload.selectedEntry.judul}
          mode="admin-manual"
          ddaTableId={manualUploadMeta.ddaTableId}
          yearId={manualUploadMeta.yearId}
          onUploaded={(res) => {
            if (res?.storageWarning) {
              toast.info("Tersimpan dengan catatan Storage", res.storageWarning);
            } else {
              toast.success(
                `Berkas tahun ${manualUploadMeta.yearNum} berhasil disimpan`,
                "Perbandingan YoY diperbarui otomatis."
              );
            }
            void loadComparison({
              noTabel: selectedNoTabel,
              baseId: baseYearId,
              targetId: targetYearId,
            });
          }}
        />
      )}
    </div>
  );
}
