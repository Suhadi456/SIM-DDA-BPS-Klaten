"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Filter,
  History,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Star,
  Table2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { DDA_CHAPTERS, formatDateTimeID } from "@/lib/constants";
import { exportMonitoringExcel } from "@/lib/excel-export";
import {
  parseMasterDdaWorkbookDetailed,
  type SkippedMasterRow,
} from "@/lib/excel-parser";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  DdaTable,
  DdaYear,
  IndesignStatus,
  MasterImportRow,
  OpdAgency,
  SimdasiStatus,
  TableSifat,
  TableSubmission,
} from "@/types/dda";

interface MonitoringTabProps {
  years: DdaYear[];
  selectedYear: DdaYear | null;
  onSelectYear: (yearId: string) => void;
  agencies: OpdAgency[];
  tables: DdaTable[];
  stats: {
    totalTables: number;
    uploadedCount: number;
    indesignDoneCount: number;
    wajibTotalCount: number;
    wajibDoneCount: number;
  };
  onRefresh: () => Promise<void>;
  onJumpCompare: (noTabel: string) => void;
}

export default function MonitoringTab({
  years,
  selectedYear,
  onSelectYear,
  agencies,
  tables,
  stats,
  onRefresh,
  onJumpCompare,
}: MonitoringTabProps) {
  const toast = useToast();

  // Filter states
  const [search, setSearch] = useState("");
  const [babFilter, setBabFilter] = useState("");
  const [opdFilter, setOpdFilter] = useState("");
  const [uploadFilter, setUploadFilter] = useState("");
  const [indesignFilter, setIndesignFilter] = useState("");
  const [wajibFilter, setWajibFilter] = useState("");
  const [pjFilter, setPjFilter] = useState("");

  // Inline quick-save & Edit FGD modal
  const [savingId, setSavingId] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<DdaTable | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    status_indesign: IndesignStatus;
    status_simdasi: SimdasiStatus;
    pj_cek_data: string;
    hasil_pengecekan: string;
    hasil_desk_fgd: string;
    keterangan: string;
  }>({
    status_indesign: "Belum Dientri",
    status_simdasi: "Belum Dientri",
    pj_cek_data: "",
    hasil_pengecekan: "",
    hasil_desk_fgd: "",
    keterangan: "",
  });

  // Modal Tambah 1 Tabel Manual
  const [addOpen, setAddOpen] = useState(false);
  const [addingTable, setAddingTable] = useState(false);
  const [newTableDraft, setNewTableDraft] = useState<{
    no_tabel: string;
    bab: number;
    judul: string;
    opd_id: string;
    is_wajib: boolean;
    sifat: TableSifat;
    pj_cek_data: string;
    keterangan: string;
  }>({
    no_tabel: "",
    bab: 1,
    judul: "",
    opd_id: agencies[0]?.id ?? "",
    is_wajib: false,
    sifat: "Desentralisasi",
    pj_cek_data: "",
    keterangan: "",
  });

  // Modal Riwayat Versi Unggahan
  const [historyTarget, setHistoryTarget] = useState<DdaTable | null>(null);
  const [historyRows, setHistoryRows] = useState<TableSubmission[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Import Master Excel modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<MasterImportRow[]>([]);
  const [importSkipped, setImportSkipped] = useState<SkippedMasterRow[]>([]);
  const [importMeta, setImportMeta] = useState<{
    sourceSheet: string;
    usedFgdSheet: string | null;
  } | null>(null);
  const [importFileName, setImportFileName] = useState("");
  const [importing, setImporting] = useState(false);

  const uniquePjs = useMemo(() => {
    const set = new Set<string>();
    for (const t of tables) {
      if (t.pj_cek_data?.trim()) set.add(t.pj_cek_data.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tables]);

  const filteredTables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tables.filter((t) => {
      if (babFilter && String(t.bab) !== babFilter) return false;
      if (opdFilter && t.opd_id !== opdFilter) return false;
      if (uploadFilter === "sudah" && !t.has_submission) return false;
      if (uploadFilter === "belum" && t.has_submission) return false;
      if (indesignFilter && t.status_indesign !== indesignFilter) return false;
      if (wajibFilter === "ya" && !t.is_wajib) return false;
      if (wajibFilter === "tidak" && t.is_wajib) return false;
      if (pjFilter === "__EMPTY__" && t.pj_cek_data.trim() !== "") return false;
      if (
        pjFilter &&
        pjFilter !== "__EMPTY__" &&
        t.pj_cek_data.trim().toLowerCase() !== pjFilter.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${t.no_tabel} ${t.judul} ${t.opd_name ?? ""} ${t.pj_cek_data} ${t.hasil_pengecekan} ${t.hasil_desk_fgd} ${t.keterangan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    tables,
    search,
    babFilter,
    opdFilter,
    uploadFilter,
    indesignFilter,
    wajibFilter,
    pjFilter,
  ]);

  const handleQuickPatch = async (
    tableId: string,
    patch: Partial<DdaTable>,
    successMsg?: string
  ) => {
    setSavingId(tableId);
    try {
      const res = await fetch(`/api/admin/tables/${tableId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error("Gagal menyimpan perubahan", data.error);
        return;
      }
      if (successMsg) toast.success(successMsg);
      await onRefresh();
    } catch {
      toast.error("Kesalahan jaringan", "Perubahan tidak dapat disimpan.");
    } finally {
      setSavingId(null);
    }
  };

  const openEditModal = (t: DdaTable) => {
    setEditingRow(t);
    setEditDraft({
      status_indesign: t.status_indesign,
      status_simdasi: t.status_simdasi,
      pj_cek_data: t.pj_cek_data || "",
      hasil_pengecekan: t.hasil_pengecekan || "",
      hasil_desk_fgd: t.hasil_desk_fgd || "",
      keterangan: t.keterangan || "",
    });
  };

  const handleSaveEditModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    await handleQuickPatch(
      editingRow.id,
      editDraft,
      `Catatan FGD Tabel ${editingRow.no_tabel} disimpan`
    );
    setEditingRow(null);
  };

  const handleDeleteTable = async (t: DdaTable) => {
    const confirmed = window.confirm(
      `Hapus Tabel ${t.no_tabel} (${t.judul}) beserta seluruh riwayat unggahannya pada tahun ${selectedYear?.year}?`
    );
    if (!confirmed) return;

    setDeletingId(t.id);
    try {
      const res = await fetch(`/api/admin/tables/${t.id}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error("Gagal menghapus tabel", data.error);
        return;
      }
      toast.success(`Tabel ${t.no_tabel} dihapus`);
      setEditingRow(null);
      await onRefresh();
    } catch {
      toast.error("Kesalahan jaringan saat menghapus tabel.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreateSingleTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedYear) return;
    setAddingTable(true);
    try {
      const res = await fetch("/api/admin/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year_id: selectedYear.id,
          ...newTableDraft,
          opd_id: newTableDraft.opd_id || agencies[0]?.id,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error("Gagal menambah tabel", data.error);
        return;
      }
      toast.success(`Tabel ${newTableDraft.no_tabel} ditambahkan`);
      setAddOpen(false);
      setNewTableDraft({
        no_tabel: "",
        bab: 1,
        judul: "",
        opd_id: agencies[0]?.id ?? "",
        is_wajib: false,
        sifat: "Desentralisasi",
        pj_cek_data: "",
        keterangan: "",
      });
      await onRefresh();
    } catch {
      toast.error("Kesalahan jaringan.");
    } finally {
      setAddingTable(false);
    }
  };

  const openVersionHistory = async (t: DdaTable) => {
    setHistoryTarget(t);
    setHistoryRows([]);
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/admin/tables/${t.id}/submissions`);
      const data = (await res.json()) as {
        submissions?: TableSubmission[];
        error?: string;
      };
      if (!res.ok) {
        toast.error("Gagal memuat riwayat versi", data.error);
        return;
      }
      setHistoryRows(data.submissions ?? []);
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleImportFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      const detailed = parseMasterDdaWorkbookDetailed(buffer);
      setImportMeta({
        sourceSheet: detailed.sourceSheet,
        usedFgdSheet: detailed.usedFgdSheet,
      });
      setImportSkipped(detailed.skipped);

      if (detailed.rows.length === 0) {
        toast.error(
          "Tidak ada baris master yang terbaca",
          "Pastikan terdapat kolom 'No tabel' dan 'Judul' pada sheet List Tabel."
        );
        setImportPreview([]);
        return;
      }
      setImportPreview(detailed.rows);
      toast.info(
        `Terbaca ${detailed.rows.length} tabel master`,
        detailed.skipped.length > 0
          ? `${detailed.skipped.length} baris dilewati (kosong/duplikat).`
          : "Periksa pratinjau lalu klik Konfirmasi Import."
      );
    } catch {
      toast.error(
        "Gagal membaca file Excel",
        "Pastikan format .xlsx/.xls/.csv valid."
      );
      setImportPreview([]);
      setImportSkipped([]);
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedYear || importPreview.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch("/api/admin/tables/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          yearId: selectedYear.id,
          rows: importPreview,
        }),
      });
      const data = (await res.json()) as {
        imported?: number;
        createdAgencies?: number;
        error?: string;
      };
      if (!res.ok) {
        toast.error("Import gagal", data.error);
        return;
      }
      toast.success(
        `Berhasil mengimpor ${data.imported ?? importPreview.length} tabel`,
        data.createdAgencies
          ? `${data.createdAgencies} OPD baru otomatis dibuatkan kode akses.`
          : "Daftar master tabel telah diperbarui."
      );
      setImportOpen(false);
      setImportPreview([]);
      setImportSkipped([]);
      setImportFileName("");
      await onRefresh();
    } catch {
      toast.error("Kesalahan jaringan saat mengimpor data.");
    } finally {
      setImporting(false);
    }
  };

  const resetFilters = () => {
    setSearch("");
    setBabFilter("");
    setOpdFilter("");
    setUploadFilter("");
    setIndesignFilter("");
    setWajibFilter("");
    setPjFilter("");
  };

  const pct = (part: number, total: number) =>
    total > 0 ? Math.round((part / total) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* 4 Kartu KPI Ringkasan */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Total Tabel
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-[#0F2942]">
              <Table2 className="h-4 w-4" />
            </div>
          </div>
          <p className="tabular-nums mt-2 text-2xl font-extrabold text-slate-900">
            {stats.totalTables}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Master edisi DDA {selectedYear?.year ?? "—"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Sudah Upload Berkas
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-[#005BAA]">
              <Upload className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="tabular-nums text-2xl font-extrabold text-[#005BAA]">
              {stats.uploadedCount}
            </p>
            <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#005BAA]">
              {pct(stats.uploadedCount, stats.totalTables)}%
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {stats.totalTables - stats.uploadedCount} tabel belum diunggah OPD
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Sudah Entri InDesign
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="tabular-nums text-2xl font-extrabold text-emerald-700">
              {stats.indesignDoneCount}
            </p>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
              {pct(stats.indesignDoneCount, stats.totalTables)}%
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {stats.totalTables - stats.indesignDoneCount} tabel belum dientri
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Tabel Wajib Selesai
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Star className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="tabular-nums text-2xl font-extrabold text-amber-700">
              {stats.wajibDoneCount}
              <span className="text-base font-semibold text-slate-400">
                /{stats.wajibTotalCount}
              </span>
            </p>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
              {pct(stats.wajibDoneCount, stats.wajibTotalCount)}%
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Prioritas utama rilis publikasi
          </p>
        </div>
      </div>

      {/* Bilah Aksi & Filter Bar */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="mon-year"
              className="text-xs font-semibold text-slate-600"
            >
              Tahun DDA:
            </label>
            <select
              id="mon-year"
              value={selectedYear?.id ?? ""}
              onChange={(e) => onSelectYear(e.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-[#005BAA]"
            >
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.year} {y.is_active ? "(Aktif)" : "(Arsip)"}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500">
              Menampilkan{" "}
              <strong className="text-slate-800">{filteredTables.length}</strong>{" "}
              dari {tables.length} tabel
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setNewTableDraft((prev) => ({
                  ...prev,
                  opd_id: prev.opd_id || agencies[0]?.id || "",
                }));
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#005BAA] hover:text-[#005BAA]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Tabel
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#005BAA] hover:text-[#005BAA]"
            >
              <FileUp className="h-3.5 w-3.5" />
              Import Master Excel
            </button>
            <button
              type="button"
              onClick={() => {
                exportMonitoringExcel(
                  filteredTables,
                  String(selectedYear?.year ?? "DDA")
                );
                toast.success("Rekap Monitoring & FGD (.xlsx) diunduh");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#005BAA] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#004889]"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor Rekap .xlsx
            </button>
          </div>
        </div>

        {/* Filter Inputs */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no tabel, judul, dinas, catatan FGD..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs outline-none focus:border-[#005BAA]"
            />
          </div>

          <select
            value={babFilter}
            onChange={(e) => setBabFilter(e.target.value)}
            aria-label="Filter Bab"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-[#005BAA]"
          >
            <option value="">Semua Bab (1–13)</option>
            {DDA_CHAPTERS.map((c) => (
              <option key={c.bab} value={String(c.bab)}>
                Bab {c.bab}: {c.name}
              </option>
            ))}
          </select>

          <select
            value={opdFilter}
            onChange={(e) => setOpdFilter(e.target.value)}
            aria-label="Filter Dinas/OPD"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-[#005BAA]"
          >
            <option value="">Semua Dinas/OPD</option>
            {agencies.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={uploadFilter}
            onChange={(e) => setUploadFilter(e.target.value)}
            aria-label="Filter Status Upload"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-[#005BAA]"
          >
            <option value="">Upload: Semua</option>
            <option value="sudah">Sudah Upload</option>
            <option value="belum">Belum Upload</option>
          </select>

          <select
            value={indesignFilter}
            onChange={(e) => setIndesignFilter(e.target.value)}
            aria-label="Filter Status InDesign"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-[#005BAA]"
          >
            <option value="">InDesign: Semua</option>
            <option value="Sudah Dientri">Sudah Dientri</option>
            <option value="Belum Dientri">Belum Dientri</option>
          </select>

          <div className="flex gap-1.5">
            <select
              value={wajibFilter}
              onChange={(e) => setWajibFilter(e.target.value)}
              aria-label="Filter Tabel Wajib"
              className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-[#005BAA]"
            >
              <option value="">Wajib</option>
              <option value="ya">Ya</option>
              <option value="tidak">Tambahan</option>
            </select>

            <select
              value={pjFilter}
              onChange={(e) => setPjFilter(e.target.value)}
              aria-label="Filter PJ Cek Data"
              className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-[#005BAA]"
            >
              <option value="">PJ: Semua</option>
              <option value="__EMPTY__">(Kosong)</option>
              {uniquePjs.map((pj) => (
                <option key={pj} value={pj}>
                  {pj}
                </option>
              ))}
            </select>
          </div>
        </div>

        {(search ||
          babFilter ||
          opdFilter ||
          uploadFilter ||
          indesignFilter ||
          wajibFilter ||
          pjFilter) && (
          <div className="flex items-center justify-between pt-1 text-xs">
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Filter className="h-3.5 w-3.5" /> Filter aktif
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-[#005BAA] hover:underline"
            >
              Reset Semua Filter
            </button>
          </div>
        )}
      </section>

      {/* Tabel Monitoring & Pengecekan FGD (Inline Edit) */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="w-20 px-3 py-3 font-semibold">No Tabel</th>
                <th className="min-w-[230px] px-3 py-3 font-semibold">
                  Judul Tabel &amp; Dinas
                </th>
                <th className="w-44 px-3 py-3 font-semibold">Berkas Upload</th>
                <th className="w-36 px-3 py-3 font-semibold">InDesign</th>
                <th className="w-36 px-3 py-3 font-semibold">SIMDASI</th>
                <th className="w-28 px-3 py-3 font-semibold">PJ Cek Data</th>
                <th className="min-w-[190px] px-3 py-3 font-semibold">
                  Hasil Pengecekan &amp; Desk FGD
                </th>
                <th className="w-28 px-3 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTables.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-sm text-slate-400"
                  >
                    Tidak ada tabel yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredTables.map((t) => {
                  const isSaving = savingId === t.id;
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="font-mono-code px-3 py-2.5 align-top font-bold text-[#005BAA]">
                        <div>{t.no_tabel}</div>
                        <div className="mt-1 flex flex-wrap gap-1 font-sans">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            Bab {t.bab}
                          </span>
                          {t.is_wajib && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              Wajib
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 align-top">
                        <p className="font-semibold leading-snug text-slate-900">
                          {t.judul}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {t.opd_name} &middot;{" "}
                          <span className="font-medium text-slate-600">
                            {t.sifat}
                          </span>
                        </p>
                      </td>

                      <td className="px-3 py-2.5 align-top">
                        {t.has_submission && t.latest_submission ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              Terunggah
                            </span>
                            <p
                              className="font-mono-code max-w-[160px] truncate text-[10px] text-slate-700"
                              title={t.latest_submission.file_name}
                            >
                              {t.latest_submission.file_name}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {formatDateTimeID(t.latest_submission.uploaded_at)}
                            </p>
                            <div className="flex items-center gap-2 pt-0.5">
                              <a
                                href={`/api/admin/submissions/${t.latest_submission.id}/download`}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-[#005BAA] hover:underline"
                              >
                                <Download className="h-3 w-3" />
                                Unduh
                              </a>
                              <button
                                type="button"
                                onClick={() => void openVersionHistory(t)}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-slate-900 hover:underline"
                              >
                                <History className="h-3 w-3" />
                                Versi
                              </button>
                            </div>
                          </div>
                        ) : (
                          <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                            Belum Upload
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-2.5 align-top">
                        <select
                          disabled={isSaving}
                          value={t.status_indesign}
                          onChange={(e) =>
                            void handleQuickPatch(
                              t.id,
                              { status_indesign: e.target.value as IndesignStatus },
                              `InDesign Tabel ${t.no_tabel} diperbarui`
                            )
                          }
                          aria-label={`Status InDesign ${t.no_tabel}`}
                          className={`w-full rounded-lg border px-2 py-1 text-[11px] font-semibold outline-none ${
                            t.status_indesign === "Sudah Dientri"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                          }`}
                        >
                          <option value="Sudah Dientri">Sudah Dientri</option>
                          <option value="Belum Dientri">Belum Dientri</option>
                        </select>
                      </td>

                      <td className="px-3 py-2.5 align-top">
                        <select
                          disabled={isSaving}
                          value={t.status_simdasi}
                          onChange={(e) =>
                            void handleQuickPatch(
                              t.id,
                              { status_simdasi: e.target.value as SimdasiStatus },
                              `SIMDASI Tabel ${t.no_tabel} diperbarui`
                            )
                          }
                          aria-label={`Status SIMDASI ${t.no_tabel}`}
                          className={`w-full rounded-lg border px-2 py-1 text-[11px] font-semibold outline-none ${
                            t.status_simdasi === "Sudah Dientri"
                              ? "border-sky-200 bg-sky-50 text-[#005BAA]"
                              : t.status_simdasi === "Tidak Perlu"
                                ? "border-slate-200 bg-slate-100 text-slate-500"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                          }`}
                        >
                          <option value="Sudah Dientri">Sudah Dientri</option>
                          <option value="Belum Dientri">Belum Dientri</option>
                          <option value="Tidak Perlu">Tidak Perlu</option>
                        </select>
                      </td>

                      <td className="px-3 py-2.5 align-top">
                        <span className="inline-block rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700">
                          {t.pj_cek_data || "—"}
                        </span>
                      </td>

                      <td className="px-3 py-2.5 align-top text-[11px]">
                        {t.hasil_pengecekan ? (
                          <p className="text-slate-800">
                            <span className="font-semibold text-slate-500">
                              Cek:
                            </span>{" "}
                            {t.hasil_pengecekan}
                          </p>
                        ) : (
                          <p className="text-slate-400">Belum ada catatan cek</p>
                        )}
                        {t.hasil_desk_fgd && (
                          <p className="mt-0.5 text-[#005BAA]">
                            <span className="font-semibold">FGD:</span>{" "}
                            {t.hasil_desk_fgd}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-2.5 text-right align-top">
                        <div className="flex flex-col items-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(t)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#005BAA] hover:text-[#005BAA]"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit FGD
                          </button>
                          <button
                            type="button"
                            onClick={() => onJumpCompare(t.no_tabel)}
                            className="text-[11px] font-semibold text-[#005BAA] hover:underline"
                          >
                            Bandingkan YoY &rarr;
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Tambah 1 Tabel Manual */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F2942] px-5 py-3.5 text-white">
              <h3 className="text-sm font-bold">
                Tambah Tabel DDA Baru ({selectedYear?.year})
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Tutup modal tambah tabel"
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateSingleTable}
              className="space-y-3.5 p-5 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nomor Tabel *
                  </label>
                  <input
                    type="text"
                    required
                    value={newTableDraft.no_tabel}
                    onChange={(e) => {
                      const val = e.target.value;
                      const m = val.match(/^(\d+)/);
                      setNewTableDraft((d) => ({
                        ...d,
                        no_tabel: val,
                        bab: m
                          ? Math.min(13, Math.max(1, parseInt(m[1], 10)))
                          : d.bab,
                      }));
                    }}
                    placeholder="Contoh: 2.5.2"
                    className="font-mono-code w-full rounded-lg border border-slate-300 px-3 py-2 font-bold outline-none focus:border-[#005BAA]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Bab Publikasi *
                  </label>
                  <select
                    value={newTableDraft.bab}
                    onChange={(e) =>
                      setNewTableDraft((d) => ({
                        ...d,
                        bab: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                  >
                    {DDA_CHAPTERS.map((c) => (
                      <option key={c.bab} value={c.bab}>
                        Bab {c.bab}: {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Judul Tabel *
                </label>
                <input
                  type="text"
                  required
                  value={newTableDraft.judul}
                  onChange={(e) =>
                    setNewTableDraft((d) => ({ ...d, judul: e.target.value }))
                  }
                  placeholder="Contoh: Jumlah Sertifikat Tanah Wakaf Menurut Kecamatan..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Dinas / OPD Sumber Data *
                </label>
                <select
                  required
                  value={newTableDraft.opd_id}
                  onChange={(e) =>
                    setNewTableDraft((d) => ({ ...d, opd_id: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                >
                  {agencies.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Sifat Data
                  </label>
                  <select
                    value={newTableDraft.sifat}
                    onChange={(e) =>
                      setNewTableDraft((d) => ({
                        ...d,
                        sifat: e.target.value as TableSifat,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                  >
                    <option value="Desentralisasi">Desentralisasi</option>
                    <option value="Sentralisasi">Sentralisasi</option>
                    <option value="Interoperabilitas">Interoperabilitas</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    PJ Cek Data
                  </label>
                  <input
                    type="text"
                    value={newTableDraft.pj_cek_data}
                    onChange={(e) =>
                      setNewTableDraft((d) => ({
                        ...d,
                        pj_cek_data: e.target.value,
                      }))
                    }
                    placeholder="Contoh: Alfi"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 select-none">
                <input
                  type="checkbox"
                  checked={newTableDraft.is_wajib}
                  onChange={(e) =>
                    setNewTableDraft((d) => ({
                      ...d,
                      is_wajib: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#005BAA]"
                />
                <span className="font-semibold text-slate-700">
                  Tandai sebagai Tabel Wajib / Prioritas
                </span>
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={addingTable}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#005BAA] px-4 py-2 font-semibold text-white hover:bg-[#004889] disabled:opacity-50"
                >
                  {addingTable && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan Tabel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Cepat Catatan FGD & PJ + Hapus Tabel */}
      {editingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F2942] px-5 py-3.5 text-white">
              <div>
                <h3 className="text-sm font-bold">
                  Edit Pengecekan &amp; FGD — Tabel {editingRow.no_tabel}
                </h3>
                <p className="mt-0.5 line-clamp-1 text-xs text-sky-200/85">
                  {editingRow.judul}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                aria-label="Tutup modal edit FGD"
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditModal} className="space-y-3.5 p-5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Status InDesign
                  </label>
                  <select
                    value={editDraft.status_indesign}
                    onChange={(e) =>
                      setEditDraft((d) => ({
                        ...d,
                        status_indesign: e.target.value as IndesignStatus,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                  >
                    <option value="Sudah Dientri">Sudah Dientri</option>
                    <option value="Belum Dientri">Belum Dientri</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Status SIMDASI
                  </label>
                  <select
                    value={editDraft.status_simdasi}
                    onChange={(e) =>
                      setEditDraft((d) => ({
                        ...d,
                        status_simdasi: e.target.value as SimdasiStatus,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                  >
                    <option value="Sudah Dientri">Sudah Dientri</option>
                    <option value="Belum Dientri">Belum Dientri</option>
                    <option value="Tidak Perlu">Tidak Perlu</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  PJ Cek Data
                </label>
                <input
                  type="text"
                  value={editDraft.pj_cek_data}
                  onChange={(e) =>
                    setEditDraft((d) => ({ ...d, pj_cek_data: e.target.value }))
                  }
                  placeholder="Contoh: Alfi, Aan, Evan, Wisnu..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Hasil Pengecekan
                </label>
                <textarea
                  rows={2}
                  value={editDraft.hasil_pengecekan}
                  onChange={(e) =>
                    setEditDraft((d) => ({
                      ...d,
                      hasil_pengecekan: e.target.value,
                    }))
                  }
                  placeholder="Temuan pengecekan angka, ribuan, endash, atau kecurigaan anomali..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Hasil Desk saat FGD
                </label>
                <textarea
                  rows={2}
                  value={editDraft.hasil_desk_fgd}
                  onChange={(e) =>
                    setEditDraft((d) => ({
                      ...d,
                      hasil_desk_fgd: e.target.value,
                    }))
                  }
                  placeholder="Keputusan atau tindak lanjut hasil konfirmasi bersama OPD saat FGD..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Keterangan Tambahan
                </label>
                <input
                  type="text"
                  value={editDraft.keterangan}
                  onChange={(e) =>
                    setEditDraft((d) => ({ ...d, keterangan: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                />
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={deletingId === editingRow.id}
                  onClick={() => void handleDeleteTable(editingRow)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Tabel
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingRow(null)}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingId === editingRow.id}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#005BAA] px-4 py-2 font-semibold text-white hover:bg-[#004889] disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Simpan Perubahan
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Riwayat Versi Unggahan */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F2942] px-5 py-3.5 text-white">
              <div>
                <h3 className="text-sm font-bold">
                  Riwayat Versi Unggahan — Tabel {historyTarget.no_tabel}
                </h3>
                <p className="mt-0.5 line-clamp-1 text-xs text-sky-200/85">
                  {historyTarget.judul}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                aria-label="Tutup modal riwayat versi"
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 text-xs">
              {loadingHistory ? (
                <div className="flex items-center justify-center py-10 text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#005BAA]" />
                  Memuat riwayat unggahan...
                </div>
              ) : historyRows.length === 0 ? (
                <p className="py-8 text-center text-slate-400">
                  Belum ada riwayat unggahan untuk tabel ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {historyRows.map((sub, idx) => (
                    <div
                      key={sub.id}
                      className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center ${
                        sub.is_active_version
                          ? "border-emerald-200 bg-emerald-50/50"
                          : "border-slate-200 bg-slate-50/50"
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-code font-bold text-slate-900">
                            v{historyRows.length - idx}
                          </span>
                          {sub.is_active_version ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              Versi Aktif
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              Arsip Lama
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500">
                            {formatDateTimeID(sub.uploaded_at)}
                          </span>
                        </div>
                        <p className="font-mono-code truncate font-semibold text-slate-800">
                          {sub.file_name} (Sheet: {sub.sheet_name || "-"})
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Pengunggah: {sub.pic_name || "-"} &middot; WA:{" "}
                          {sub.pic_whatsapp || "-"} &middot;{" "}
                          {sub.parsed_rows?.length ?? 0} baris terbaca
                        </p>
                      </div>

                      <a
                        href={`/api/admin/submissions/${sub.id}/download`}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#005BAA] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#004889]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Unduh Excel
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Import Master Excel (List tabel DDA 2026.xlsx) */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F2942] px-5 py-4 text-white">
              <div>
                <h3 className="text-sm font-bold">
                  Import Master Daftar Tabel DDA ({selectedYear?.year})
                </h3>
                <p className="mt-0.5 text-xs text-sky-200/85">
                  Mendukung file format List tabel DDA (sheet List Tabel &amp;
                  Pengecekan FGD)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImportOpen(false);
                  setImportPreview([]);
                  setImportSkipped([]);
                  setImportFileName("");
                }}
                aria-label="Tutup modal import master"
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center hover:border-[#005BAA] hover:bg-sky-50/40">
                <FileSpreadsheet className="h-8 w-8 text-[#005BAA]" />
                <span className="mt-2 text-sm font-semibold text-slate-800">
                  {importFileName || "Pilih file List tabel DDA (.xlsx / .csv)"}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Otomatis membuat dinas baru yang belum terdaftar beserta kode
                  akses singkatnya.
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportFileChange}
                  className="hidden"
                />
              </label>

              {importMeta && (
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded-full bg-sky-50 px-2.5 py-1 font-semibold text-[#005BAA]">
                    Sheet Utama: {importMeta.sourceSheet}
                  </span>
                  {importMeta.usedFgdSheet && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                      Digabung dgn Sheet FGD: {importMeta.usedFgdSheet}
                    </span>
                  )}
                </div>
              )}

              {importSkipped.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-950">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div className="space-y-1">
                      <p className="font-bold">
                        {importSkipped.length} baris dilewati saat pembacaan Excel:
                      </p>
                      <ul className="max-h-24 list-disc space-y-0.5 overflow-y-auto pl-4 text-[11px]">
                        {importSkipped.slice(0, 10).map((s, i) => (
                          <li key={i}>
                            Baris {s.rowNumber}: <strong>{s.reason}</strong>{" "}
                            {s.rawJudul ? `— "${s.rawJudul.slice(0, 50)}"` : ""}
                          </li>
                        ))}
                        {importSkipped.length > 10 && (
                          <li>...dan {importSkipped.length - 10} baris lainnya.</li>
                        )}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {importPreview.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                    Pratinjau Import: {importPreview.length} tabel valid siap diimpor
                    (menampilkan 10 baris pertama)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="px-3 py-2">No Tabel</th>
                          <th className="px-3 py-2">Judul</th>
                          <th className="px-3 py-2">OPD</th>
                          <th className="px-3 py-2">InDesign</th>
                          <th className="px-3 py-2">PJ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {importPreview.slice(0, 10).map((r) => (
                          <tr key={r.no_tabel}>
                            <td className="font-mono-code px-3 py-1.5 font-bold text-[#005BAA]">
                              {r.no_tabel}
                            </td>
                            <td className="max-w-xs truncate px-3 py-1.5 text-slate-800">
                              {r.judul}
                            </td>
                            <td className="max-w-[180px] truncate px-3 py-1.5 text-slate-600">
                              {r.sumber_opd}
                            </td>
                            <td className="px-3 py-1.5">{r.status_indesign}</td>
                            <td className="px-3 py-1.5">{r.pj_cek_data || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5 text-xs">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={importing || importPreview.length === 0}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#005BAA] px-4 py-2 font-semibold text-white hover:bg-[#004889] disabled:opacity-50"
              >
                {importing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Mengimpor...
                  </>
                ) : (
                  <>
                    <FileUp className="h-3.5 w-3.5" />
                    Konfirmasi Import ({importPreview.length} Tabel)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
