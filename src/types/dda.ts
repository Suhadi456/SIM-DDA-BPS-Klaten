export type TableSifat = "Sentralisasi" | "Desentralisasi" | "Interoperabilitas";
export type IndesignStatus = "Sudah Dientri" | "Belum Dientri";
export type SimdasiStatus = "Sudah Dientri" | "Belum Dientri" | "Tidak Perlu";

export interface DdaYear {
  id: string;
  year: number;
  label: string;
  is_active: boolean;
  created_at: string;
}

export interface OpdAgency {
  id: string;
  name: string;
  slug: string;
  access_code: string;
  pic_name: string;
  pic_whatsapp: string;
  is_active: boolean;
  created_at: string;
}

export interface DdaTable {
  id: string;
  year_id: string;
  opd_id: string;
  no_tabel: string;
  bab: number;
  judul: string;
  is_wajib: boolean;
  sifat: TableSifat;
  status_indesign: IndesignStatus;
  status_simdasi: SimdasiStatus;
  pj_cek_data: string;
  hasil_pengecekan: string;
  hasil_desk_fgd: string;
  keterangan: string;
  updated_at: string;
  // Hydrated join fields
  opd_name?: string;
  opd_slug?: string;
  has_submission?: boolean;
  latest_submission?: Pick<
    TableSubmission,
    "id" | "file_name" | "sheet_name" | "pic_name" | "pic_whatsapp" | "uploaded_at"
  > | null;
}

export interface ParsedRow {
  key: string;
  raw_key: string;
  values: Record<string, number | string | null>;
}

export interface TableSubmission {
  id: string;
  dda_table_id: string;
  year_id: string;
  opd_id: string;
  pic_name: string;
  pic_whatsapp: string;
  file_name: string;
  sheet_name: string;
  storage_path: string;
  row_key_column: string;
  parsed_headers: string[];
  parsed_rows: ParsedRow[];
  is_active_version: boolean;
  uploaded_at: string;
}

export type ComparisonStatus =
  | "ANOMALY_HIGH"
  | "ANOMALY_LOW"
  | "MISSING_DATA"
  | "IDENTICAL_COPY"
  | "NEW_ROW"
  | "REMOVED_ROW"
  | "NORMAL";

export interface ComparisonCellItem {
  rowKey: string;
  displayKey: string;
  baseRawKey: string | null;
  targetRawKey: string | null;
  columnKey: string;
  displayColumn: string;
  baseColumnName: string | null;
  targetColumnName: string | null;
  valOld: number | null;
  valNew: number | null;
  diff: number | null;
  pctChange: number | null;
  status: ComparisonStatus;
  isIdenticalValue: boolean;
}

export interface ColumnComparisonMeta {
  columnKey: string;
  displayColumn: string;
  baseColumnName: string;
  targetColumnName: string;
  comparableCount: number;
  identicalCount: number;
  identicalPct: number;
  isCopyPasteSuspected: boolean;
  anomalyCount: number;
  missingCount: number;
}

export interface ComparisonResult {
  thresholdPct: number;
  matchedColumns: ColumnComparisonMeta[];
  rows: ComparisonCellItem[];
  summary: {
    totalRows: number;
    matchedRowKeys: number;
    newRowsCount: number;
    removedRowsCount: number;
    anomalyHighCount: number;
    anomalyLowCount: number;
    anomalyCount: number;
    missingDataCount: number;
    normalCount: number;
    identicalComparableCount: number;
    totalComparableCount: number;
    identicalPct: number;
    isCopyPasteSuspected: boolean;
    copyPasteColumns: string[];
  };
}

export interface MasterImportRow {
  no_tabel: string;
  bab: number;
  judul: string;
  sumber_opd: string;
  is_wajib: boolean;
  sifat: TableSifat;
  status_indesign: IndesignStatus;
  status_simdasi: SimdasiStatus;
  pj_cek_data: string;
  hasil_pengecekan: string;
  hasil_desk_fgd: string;
  keterangan: string;
}
