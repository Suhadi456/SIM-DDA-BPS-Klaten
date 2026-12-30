import * as XLSX from "xlsx";
import { KLATEN_KECAMATAN, MONTHS_ID, getChapterName } from "@/lib/constants";
import type { ComparisonResult, ComparisonStatus, DdaTable } from "@/types/dda";

export function downloadTemplateExcel(
  type: "kecamatan" | "bulan",
  meta?: { noTabel?: string; judul?: string; year?: number }
) {
  const wb = XLSX.utils.book_new();
  const yearLabel = meta?.year ?? new Date().getFullYear();

  if (type === "kecamatan") {
    const rows = KLATEN_KECAMATAN.map((kec, idx) => ({
      No: idx + 1,
      Kecamatan: kec,
      [`Nilai_Utama_${yearLabel}`]: "",
      [`Nilai_Tambahan_${yearLabel}`]: "",
      Total: "",
      Keterangan: "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 6 },
      { wch: 22 },
      { wch: 20 },
      { wch: 22 },
      { wch: 16 },
      { wch: 28 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Data_26_Kecamatan");
    const safeNo = (meta?.noTabel ?? "Standar").replace(/[^a-zA-Z0-9._-]/g, "_");
    XLSX.writeFile(wb, `Template_DDA_${yearLabel}_${safeNo}_26_Kecamatan.xlsx`);
  } else {
    const rows = MONTHS_ID.map((bulan, idx) => ({
      No: idx + 1,
      Bulan: bulan,
      [`Nilai_Utama_${yearLabel}`]: "",
      [`Nilai_Tambahan_${yearLabel}`]: "",
      Total: "",
      Keterangan: "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 6 },
      { wch: 18 },
      { wch: 20 },
      { wch: 22 },
      { wch: 16 },
      { wch: 28 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Data_12_Bulan");
    const safeNo = (meta?.noTabel ?? "Standar").replace(/[^a-zA-Z0-9._-]/g, "_");
    XLSX.writeFile(wb, `Template_DDA_${yearLabel}_${safeNo}_12_Bulan.xlsx`);
  }
}

export function exportMonitoringExcel(tables: DdaTable[], yearLabel: string) {
  const wb = XLSX.utils.book_new();
  const rows = tables.map((t, idx) => ({
    "No Urut": idx + 1,
    "No Tabel": t.no_tabel,
    Bab: `Bab ${t.bab} — ${getChapterName(t.bab)}`,
    "Judul Tabel": t.judul,
    "Dinas / OPD": t.opd_name ?? "",
    "Tabel Wajib": t.is_wajib ? "Ya" : "Tidak",
    Sifat: t.sifat,
    "Status Upload": t.has_submission ? "Sudah Upload" : "Belum Upload",
    "File Terakhir": t.latest_submission?.file_name ?? "-",
    "Status InDesign": t.status_indesign,
    "Status SIMDASI": t.status_simdasi,
    "PJ Cek Data": t.pj_cek_data,
    "Hasil Pengecekan": t.hasil_pengecekan,
    "Hasil Desk saat FGD": t.hasil_desk_fgd,
    Keterangan: t.keterangan,
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [
    { wch: 9 },
    { wch: 11 },
    { wch: 28 },
    { wch: 48 },
    { wch: 34 },
    { wch: 12 },
    { wch: 16 },
    { wch: 15 },
    { wch: 28 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 30 },
    { wch: 30 },
    { wch: 26 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, "Monitoring_FGD");
  const safeName = yearLabel.replace(/[^a-zA-Z0-9_-]/g, "_");
  XLSX.writeFile(wb, `Rekap_Monitoring_FGD_${safeName}.xlsx`);
}

function statusLabelID(status: ComparisonStatus): string {
  switch (status) {
    case "ANOMALY_HIGH":
      return "Anomali Naik";
    case "ANOMALY_LOW":
      return "Anomali Turun";
    case "MISSING_DATA":
      return "Data Kosong/Hilang";
    case "IDENTICAL_COPY":
      return "Indikasi Copy-Paste (100% Sama)";
    case "NEW_ROW":
      return "Baris Baru";
    case "REMOVED_ROW":
      return "Baris Hilang";
    default:
      return "Normal";
  }
}

export function exportComparisonExcel(
  comparison: ComparisonResult,
  meta: {
    noTabel: string;
    judul: string;
    baseYear: number;
    targetYear: number;
    selectedColumn?: string;
  }
) {
  const wb = XLSX.utils.book_new();
  const filtered =
    meta.selectedColumn && meta.selectedColumn !== "ALL"
      ? comparison.rows.filter((r) => r.columnKey === meta.selectedColumn)
      : comparison.rows;

  const rows = filtered.map((r, idx) => ({
    No: idx + 1,
    "Baris (Kecamatan/Bulan)": r.displayKey,
    Kolom: r.displayColumn,
    [`Nilai ${meta.baseYear}`]: r.valOld ?? "",
    [`Nilai ${meta.targetYear}`]: r.valNew ?? "",
    Selisih: r.diff ?? "",
    "Perubahan (%)": r.pctChange !== null ? `${r.pctChange}%` : "-",
    Status: statusLabelID(r.status),
  }));

  const summaryRows = [
    { Keterangan: "Nomor Tabel", Nilai: meta.noTabel },
    { Keterangan: "Judul Tabel", Nilai: meta.judul },
    { Keterangan: "Perbandingan Tahun", Nilai: `${meta.baseYear} vs ${meta.targetYear}` },
    { Keterangan: "Ambang Batas Anomali (%)", Nilai: `${comparison.thresholdPct}%` },
    { Keterangan: "Total Baris Cocok", Nilai: comparison.summary.matchedRowKeys },
    { Keterangan: "Jumlah Sel Anomali", Nilai: comparison.summary.anomalyCount },
    { Keterangan: "Jumlah Data Kosong/Hilang", Nilai: comparison.summary.missingDataCount },
    {
      Keterangan: "Indikasi Copy-Paste (>=90% Identik)",
      Nilai: comparison.summary.isCopyPasteSuspected
        ? `YA (${comparison.summary.identicalPct}% identik)`
        : "Tidak",
    },
  ];

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 34 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Ringkasan_FGD");

  const wsDetail = XLSX.utils.json_to_sheet(rows);
  wsDetail["!cols"] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 26 },
    { wch: 16 },
    { wch: 16 },
    { wch: 15 },
    { wch: 16 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, "Perbandingan_YoY");

  const safeNo = meta.noTabel.replace(/[^a-zA-Z0-9._-]/g, "_");
  XLSX.writeFile(
    wb,
    `Komparasi_YoY_Tabel_${safeNo}_${meta.baseYear}_vs_${meta.targetYear}.xlsx`
  );
}
