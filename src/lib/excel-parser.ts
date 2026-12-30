import * as XLSX from "xlsx";
import type {
  IndesignStatus,
  MasterImportRow,
  ParsedRow,
  SimdasiStatus,
  TableSifat,
} from "@/types/dda";

export type RawCell = string | number | boolean | null | undefined;
export type RawGrid = RawCell[][];

export interface InspectedWorkbook {
  sheetNames: string[];
  sheets: Record<string, RawGrid>;
}

export interface DetectedSheetStructure {
  headerRowIndex: number;
  rowKeyColIndex: number;
  skippedNumberRowIndex: number | null;
}

export interface ParsedSheetResult {
  headers: string[];
  rowKeyColumn: string;
  rows: ParsedRow[];
  headerRowIndex: number;
  rowKeyColIndex: number;
  skippedBpsNumberRow: boolean;
}

export interface SkippedMasterRow {
  rowNumber: number;
  reason: string;
  rawNoTabel: string;
  rawJudul: string;
}

export interface MasterImportDetailedResult {
  rows: MasterImportRow[];
  skipped: SkippedMasterRow[];
  sourceSheet: string;
  usedFgdSheet: string | null;
}

/**
 * Normalisasi kunci baris agar format antar tahun tetap cocok.
 * Contoh:
 * - "01 Prambanan"        -> "prambanan"
 * - "01. Kec. Prambanan"  -> "prambanan"
 * - "Kecamatan Prambanan" -> "prambanan"
 * - "3310010 Prambanan"   -> "prambanan"
 * - "Januari/January"     -> "januari"
 */
export function normalizeRowKey(raw: string): string {
  if (!raw) return "";
  let s = String(raw).trim();
  // Ambil teks sebelum tanda '/' (dwibahasa BPS: "Januari/January")
  if (s.includes("/")) {
    s = s.split("/")[0].trim();
  }
  // Hapus awalan kode angka/nomor urut: "01 Prambanan", "01. Prambanan", "1) Prambanan", "3310010 - Prambanan"
  s = s.replace(/^\d+[\s.):_-]+/g, "").trim();
  // Hapus awalan tingkat wilayah umum ("Kec.", "Kecamatan", "Kel.", "Kelurahan", "Desa", "Kab.", "Kabupaten")
  s = s
    .replace(/^(kecamatan|kec\.?|kelurahan|kel\.?|desa|kabupaten|kab\.?)\s+/i, "")
    .trim();
  // Hapus catatan kaki simbol di akhir nama
  s = s.replace(/[\*\^]+$/g, "").trim();
  s = s.replace(/\s+/g, " ").toLowerCase();
  return s;
}

/**
 * Normalisasi nama kolom agar judul kolom dwibahasa tetap cocok.
 * Contoh:
 * - "Hak Milik/ Owns Right" -> "hak milik"
 * - "Total/ Total"          -> "total"
 * - "Jumlah Curah Hujan (mm)/ Rainfall" -> "jumlah curah hujan (mm)"
 */
export function normalizeColName(raw: string): string {
  if (!raw) return "";
  let s = String(raw).replace(/\r?\n/g, " ").trim();
  if (s.includes("/")) {
    s = s.split("/")[0].trim();
  }
  s = s.replace(/\s+/g, " ").toLowerCase();
  return s;
}

/**
 * Cek apakah sebuah baris merupakan baris nomor kolom khas BPS:
 * seperti (-1), (-2), (-3), -1, -2, (1), (2), [1], [2].
 */
export function isBpsColumnNumberRow(row: RawCell[] | undefined): boolean {
  if (!row || row.length === 0) return false;
  const nonEmpty = row
    .map((c) => (c === null || c === undefined ? "" : String(c).trim()))
    .filter(Boolean);

  if (nonEmpty.length < 2) return false;

  const bpsNumPattern = /^[\(\[]?\s*-?\d+\s*[\)\]]?$/;
  const matchCount = nonEmpty.filter((cell) => bpsNumPattern.test(cell)).length;
  return matchCount / nonEmpty.length >= 0.7;
}

function isTitleOrMetaRow(row: RawCell[] | undefined): boolean {
  if (!row) return true;
  const nonEmpty = row
    .map((c) => (c === null || c === undefined ? "" : String(c).trim()))
    .filter(Boolean);
  if (nonEmpty.length === 0) return true;
  if (nonEmpty.length === 1) return true;
  return false;
}

/**
 * Parsing angka yang tahan terhadap format Excel Indonesia ("1.250,50") maupun standar US ("1,250.50").
 */
export function parseNumericValue(raw: RawCell): number | string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === "boolean") return raw ? 1 : 0;

  const trimmed = String(raw).trim();
  if (
    !trimmed ||
    trimmed === "-" ||
    trimmed === "–" ||
    trimmed === "—" ||
    trimmed === "..." ||
    trimmed === ".." ||
    trimmed.toLowerCase() === "n/a" ||
    trimmed.toLowerCase() === "na" ||
    trimmed.toLowerCase() === "null"
  ) {
    return null;
  }

  const cleaned = trimmed
    .replace(/\s+/g, "")
    .replace(/^Rp\.?/i, "")
    .replace(/%$/, "");

  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : trimmed;
  }

  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    const normalized = cleaned.replace(/\./g, "").replace(",", ".");
    const num = Number(normalized);
    return Number.isFinite(num) ? num : trimmed;
  }

  if (/^-?\d+,\d+$/.test(cleaned)) {
    const num = Number(cleaned.replace(",", "."));
    return Number.isFinite(num) ? num : trimmed;
  }

  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    const num = Number(cleaned.replace(/,/g, ""));
    return Number.isFinite(num) ? num : trimmed;
  }

  return trimmed;
}

export function inspectWorkbook(buffer: ArrayBuffer): InspectedWorkbook {
  const wb = XLSX.read(buffer, { type: "array", raw: true });
  const sheets: Record<string, RawGrid> = {};

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const grid = XLSX.utils.sheet_to_json<RawCell[]>(ws, {
      header: 1,
      defval: null,
      blankrows: false,
    });
    sheets[sheetName] = grid;
  }

  return {
    sheetNames: wb.SheetNames,
    sheets,
  };
}

export function detectSheetStructure(grid: RawGrid): DetectedSheetStructure {
  const scanLimit = Math.min(grid.length, 25);
  let headerRowIndex = 0;
  let bestScore = -1;

  for (let r = 0; r < scanLimit; r++) {
    const row = grid[r];
    if (!row || isTitleOrMetaRow(row) || isBpsColumnNumberRow(row)) continue;

    const cells = row.map((c) =>
      c === null || c === undefined ? "" : String(c).trim()
    );
    const nonEmpty = cells.filter(Boolean);
    if (nonEmpty.length < 2) continue;

    const textCells = nonEmpty.filter(
      (val) => typeof parseNumericValue(val) === "string"
    );
    let score = textCells.length * 3 + nonEmpty.length;

    const rowJoined = nonEmpty.join(" ").toLowerCase();
    if (
      rowJoined.includes("kecamatan") ||
      rowJoined.includes("bulan") ||
      rowJoined.includes("district") ||
      rowJoined.includes("month") ||
      rowJoined.includes("partai") ||
      rowJoined.includes("jenis") ||
      rowJoined.includes("wilayah") ||
      rowJoined.includes("uraian") ||
      rowJoined.includes("jumlah") ||
      rowJoined.includes("total")
    ) {
      score += 12;
    }

    if (r + 1 < grid.length && isBpsColumnNumberRow(grid[r + 1])) {
      score += 25;
    }

    if (score > bestScore) {
      bestScore = score;
      headerRowIndex = r;
    }
  }

  const skippedNumberRowIndex =
    headerRowIndex + 1 < grid.length && isBpsColumnNumberRow(grid[headerRowIndex + 1])
      ? headerRowIndex + 1
      : null;

  const headerRow = grid[headerRowIndex] ?? [];
  let rowKeyColIndex = 0;

  const keyKeywords = [
    "kecamatan",
    "district",
    "bulan",
    "month",
    "desa",
    "kelurahan",
    "wilayah",
    "partai",
    "uraian",
    "jenis",
    "kategori",
    "komoditas",
    "kabupaten",
    "nama",
  ];

  let foundKeywordCol = -1;
  for (let c = 0; c < headerRow.length; c++) {
    const h = String(headerRow[c] ?? "").toLowerCase().trim();
    if (!h) continue;
    if (keyKeywords.some((kw) => h.includes(kw))) {
      foundKeywordCol = c;
      break;
    }
  }

  if (foundKeywordCol >= 0) {
    rowKeyColIndex = foundKeywordCol;
  } else {
    const firstHeader = String(headerRow[0] ?? "").toLowerCase().trim();
    if (
      (firstHeader === "no" ||
        firstHeader === "no." ||
        firstHeader === "kode" ||
        firstHeader === "") &&
      headerRow.length > 1
    ) {
      rowKeyColIndex = 1;
    }
  }

  return {
    headerRowIndex,
    rowKeyColIndex,
    skippedNumberRowIndex,
  };
}

/**
 * Parsing sheet dengan opsi baris header, kolom patokan, serta penggabungan 2 baris header (untuk tabel bertingkat BPS).
 */
export function parseSheetWithOptions(
  grid: RawGrid,
  headerRowIndex: number,
  rowKeyColIndex: number,
  mergeSecondHeaderRow = false
): ParsedSheetResult {
  const safeHeaderIdx = Math.max(
    0,
    Math.min(headerRowIndex, Math.max(0, grid.length - 1))
  );
  const rawHeaderRow = grid[safeHeaderIdx] ?? [];
  const secondHeaderRow =
    mergeSecondHeaderRow && safeHeaderIdx + 1 < grid.length
      ? grid[safeHeaderIdx + 1] ?? []
      : null;

  let maxCols = Math.max(rawHeaderRow.length, secondHeaderRow?.length ?? 0);
  for (
    let r = safeHeaderIdx + 1;
    r < Math.min(grid.length, safeHeaderIdx + 15);
    r++
  ) {
    if (grid[r] && grid[r].length > maxCols) {
      maxCols = grid[r].length;
    }
  }

  const headers: string[] = [];
  const usedNames = new Map<string, number>();
  let lastParentGroup = "";

  for (let c = 0; c < maxCols; c++) {
    const rawVal1 = rawHeaderRow[c];
    const part1 =
      rawVal1 !== null && rawVal1 !== undefined
        ? String(rawVal1).replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim()
        : "";
    if (part1) lastParentGroup = part1;

    let label = part1;

    if (secondHeaderRow) {
      const rawVal2 = secondHeaderRow[c];
      const part2 =
        rawVal2 !== null && rawVal2 !== undefined
          ? String(rawVal2).replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim()
          : "";

      if (part2 && !isBpsColumnNumberRow([part2, part2])) {
        const groupPrefix = part1 || (c !== rowKeyColIndex ? lastParentGroup : "");
        label =
          groupPrefix && groupPrefix.toLowerCase() !== part2.toLowerCase()
            ? `${groupPrefix} - ${part2}`
            : part2;
      }
    }

    if (!label) {
      label = c === rowKeyColIndex ? "Baris" : `Kolom ${c + 1}`;
    }

    const count = usedNames.get(label) ?? 0;
    usedNames.set(label, count + 1);
    headers.push(count === 0 ? label : `${label} (${count + 1})`);
  }

  const safeKeyCol = Math.max(
    0,
    Math.min(rowKeyColIndex, Math.max(0, headers.length - 1))
  );
  const rowKeyColumn = headers[safeKeyCol] ?? "Baris";

  let dataStartIdx = safeHeaderIdx + (secondHeaderRow ? 2 : 1);
  let skippedBpsNumberRow = false;

  if (dataStartIdx < grid.length && isBpsColumnNumberRow(grid[dataStartIdx])) {
    dataStartIdx += 1;
    skippedBpsNumberRow = true;
  }

  const rows: ParsedRow[] = [];
  const seenKeys = new Map<string, number>();

  for (let r = dataStartIdx; r < grid.length; r++) {
    const row = grid[r];
    if (
      !row ||
      row.every(
        (c) => c === null || c === undefined || String(c).trim() === ""
      )
    ) {
      continue;
    }
    if (isBpsColumnNumberRow(row)) continue;

    const rawKeyCell = row[safeKeyCol];
    const rawKeyStr =
      rawKeyCell !== null && rawKeyCell !== undefined
        ? String(rawKeyCell).replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim()
        : "";

    if (!rawKeyStr) continue;

    const lowerRaw = rawKeyStr.toLowerCase();
    if (
      lowerRaw.startsWith("sumber") ||
      lowerRaw.startsWith("source") ||
      lowerRaw.startsWith("catatan") ||
      lowerRaw.startsWith("note") ||
      lowerRaw.startsWith("keterangan") ||
      lowerRaw.startsWith("*")
    ) {
      continue;
    }

    const baseNormalized = normalizeRowKey(rawKeyStr);
    if (!baseNormalized) continue;

    const dupCount = seenKeys.get(baseNormalized) ?? 0;
    seenKeys.set(baseNormalized, dupCount + 1);
    const finalKey =
      dupCount === 0 ? baseNormalized : `${baseNormalized}_${dupCount + 1}`;

    const values: Record<string, number | string | null> = {};
    let hasAnyValue = false;

    for (let c = 0; c < headers.length; c++) {
      if (c === safeKeyCol) continue;
      const colHeader = headers[c];
      const normCol = normalizeColName(colHeader);
      if (normCol === "no" || normCol === "no." || normCol === "no urut") {
        continue;
      }
      const parsedVal = parseNumericValue(row[c]);
      values[colHeader] = parsedVal;
      if (parsedVal !== null) hasAnyValue = true;
    }

    if (hasAnyValue || baseNormalized.length > 0) {
      rows.push({
        key: finalKey,
        raw_key: rawKeyStr,
        values,
      });
    }
  }

  const activeHeaders = headers.filter((h, idx) => {
    if (idx === safeKeyCol) return true;
    const norm = normalizeColName(h);
    return norm !== "no" && norm !== "no." && norm !== "no urut";
  });

  return {
    headers: activeHeaders,
    rowKeyColumn,
    rows,
    headerRowIndex: safeHeaderIdx,
    rowKeyColIndex: safeKeyCol,
    skippedBpsNumberRow,
  };
}

/**
 * Parser rinci untuk Master Excel `List tabel DDA 2026.xlsx`
 * Mengembalikan baris valid sekaligus daftar baris yang dilewati (No tabel kosong / duplikat).
 */
export function parseMasterDdaWorkbookDetailed(
  buffer: ArrayBuffer
): MasterImportDetailedResult {
  const wb = XLSX.read(buffer, { type: "array", raw: true });
  const listSheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes("list tabel")) ??
    wb.SheetNames.find((n) => n.toLowerCase().includes("tabel")) ??
    wb.SheetNames[0];

  if (!listSheetName) {
    return { rows: [], skipped: [], sourceSheet: "", usedFgdSheet: null };
  }

  const listRows = XLSX.utils.sheet_to_json<Record<string, RawCell>>(
    wb.Sheets[listSheetName],
    { defval: "" }
  );

  const fgdSheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes("fgd")) ?? null;
  const fgdMap = new Map<
    string,
    { pj: string; hasilCek: string; hasilFgd: string }
  >();

  if (fgdSheetName) {
    const fgdRows = XLSX.utils.sheet_to_json<Record<string, RawCell>>(
      wb.Sheets[fgdSheetName],
      { defval: "" }
    );
    for (const r of fgdRows) {
      const noTabel = findField(r, ["no tabel", "no_tabel", "nomor tabel"]).trim();
      if (!noTabel) continue;
      fgdMap.set(noTabel, {
        pj: findField(r, ["pj cek data", "pj_cek_data", "pj"]).trim(),
        hasilCek: findField(r, ["hasil pengecekan", "hasil_pengecekan"]).trim(),
        hasilFgd: findField(r, [
          "hasil desk saat fgd",
          "hasil_desk_fgd",
          "hasil fgd",
        ]).trim(),
      });
    }
  }

  const rows: MasterImportRow[] = [];
  const skipped: SkippedMasterRow[] = [];
  const seenNo = new Set<string>();

  listRows.forEach((row, index) => {
    const excelRowNum = index + 2; // Baris 1 adalah header
    const noTabel = findField(row, ["no tabel", "no_tabel", "nomor tabel"]).trim();
    const judul = findField(row, ["judul", "judul tabel"]).trim();

    if (!noTabel && !judul) return; // Baris benar-benar kosong

    if (!noTabel) {
      skipped.push({
        rowNumber: excelRowNum,
        reason: "Nomor tabel kosong",
        rawNoTabel: "",
        rawJudul: judul,
      });
      return;
    }

    if (!judul) {
      skipped.push({
        rowNumber: excelRowNum,
        reason: "Judul tabel kosong",
        rawNoTabel: noTabel,
        rawJudul: "",
      });
      return;
    }

    if (seenNo.has(noTabel)) {
      skipped.push({
        rowNumber: excelRowNum,
        reason: `Nomor tabel duplikat (${noTabel})`,
        rawNoTabel: noTabel,
        rawJudul: judul,
      });
      return;
    }
    seenNo.add(noTabel);

    const babMatch = noTabel.match(/^(\d+)/);
    const babNum = babMatch
      ? Math.min(13, Math.max(1, parseInt(babMatch[1], 10)))
      : 1;

    const rawSumber = findField(row, ["sumber", "instansi", "opd", "dinas"]).trim();
    const sumberOpd = normalizeOpdSourceName(rawSumber);

    const rawIndesign = findField(row, [
      "sudah entri indesign",
      "status_indesign",
      "indesign",
    ]).toLowerCase();
    const statusIndesign: IndesignStatus =
      rawIndesign.includes("sudah") || rawIndesign === "✅"
        ? "Sudah Dientri"
        : "Belum Dientri";

    const rawWajib = findField(row, ["tabel wajib", "is_wajib", "wajib"]).toLowerCase();
    const isWajib =
      rawWajib.includes("✅") ||
      rawWajib === "ya" ||
      rawWajib === "true" ||
      rawWajib === "wajib" ||
      rawWajib === "1";

    const rawSimdasi = findField(row, [
      "entri simdasi",
      "status_simdasi",
      "simdasi",
    ]).toLowerCase();
    let statusSimdasi: SimdasiStatus = "Belum Dientri";
    if (rawSimdasi.includes("sudah") || rawSimdasi === "✅") {
      statusSimdasi = "Sudah Dientri";
    } else if (rawSimdasi === "❌" || rawSimdasi.includes("tidak")) {
      statusSimdasi = "Tidak Perlu";
    }

    const rawSifat = findField(row, [
      "sentralisasi",
      "desentralisasi",
      "sifat",
    ]).toLowerCase();
    let sifat: TableSifat = "Desentralisasi";
    if (rawSifat.includes("interoperabilitas")) {
      sifat = "Interoperabilitas";
    } else if (
      rawSifat.includes("sentralisasi") &&
      !rawSifat.includes("desentralisasi")
    ) {
      sifat = "Sentralisasi";
    }

    const fgdInfo = fgdMap.get(noTabel);
    const pj =
      findField(row, ["pj cek data", "pj_cek_data"]).trim() || fgdInfo?.pj || "";
    const hasilCek =
      findField(row, ["hasil pengecekan", "hasil_pengecekan"]).trim() ||
      fgdInfo?.hasilCek ||
      "";
    const hasilFgd =
      findField(row, ["hasil desk saat fgd", "hasil_desk_fgd"]).trim() ||
      fgdInfo?.hasilFgd ||
      "";
    const keterangan = findField(row, ["keterangan", "catatan"]).trim();

    rows.push({
      no_tabel: noTabel,
      bab: babNum,
      judul,
      sumber_opd: sumberOpd,
      is_wajib: isWajib,
      sifat,
      status_indesign: statusIndesign,
      status_simdasi: statusSimdasi,
      pj_cek_data: pj,
      hasil_pengecekan: hasilCek,
      hasil_desk_fgd: hasilFgd,
      keterangan,
    });
  });

  return {
    rows,
    skipped,
    sourceSheet: listSheetName,
    usedFgdSheet: fgdSheetName,
  };
}

export function parseMasterDdaWorkbook(buffer: ArrayBuffer): MasterImportRow[] {
  return parseMasterDdaWorkbookDetailed(buffer).rows;
}

function findField(row: Record<string, RawCell>, aliases: string[]): string {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const matchedKey = keys.find((k) =>
      k.replace(/\r?\n/g, " ").toLowerCase().includes(alias.toLowerCase())
    );
    if (matchedKey !== undefined) {
      const val = row[matchedKey];
      if (val !== null && val !== undefined) {
        return String(val);
      }
    }
  }
  return "";
}

function normalizeOpdSourceName(raw: string): string {
  if (!raw) return "BPS Kabupaten Klaten";
  const firstLine = raw.split(/\r?\n/)[0].trim();
  const lower = firstLine.toLowerCase();

  if (lower.startsWith("bps") || lower.startsWith("badan pusat statis")) {
    return "BPS Kabupaten Klaten";
  }
  if (lower.includes("pertanahan") || lower === "bpn") {
    return "BPN Kabupaten Klaten";
  }
  if (lower.includes("pekerjaan umum") || lower.includes("pupr")) {
    return "Dinas PUPR Kabupaten Klaten";
  }
  if (lower.includes("pemberdayaan masyarakat") || lower.includes("pmd")) {
    return "Dinas PMD Kabupaten Klaten";
  }
  if (lower.includes("dewan perwakilan rakyat") || lower.includes("dprd")) {
    return "Sekretariat DPRD Kabupaten Klaten";
  }
  if (lower.includes("kementrian agama") || lower.includes("kementerian agama")) {
    return "Kementerian Agama Kabupaten Klaten";
  }
  if (
    lower.includes("pendidikan, kebudayaan") ||
    lower.includes("kementrian pendidikan")
  ) {
    return "Dinas Pendidikan Kabupaten Klaten";
  }

  return firstLine.slice(0, 110);
}
