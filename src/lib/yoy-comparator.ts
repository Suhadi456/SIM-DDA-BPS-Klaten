import { normalizeColName, normalizeRowKey } from "@/lib/excel-parser";
import type {
  ColumnComparisonMeta,
  ComparisonCellItem,
  ComparisonResult,
  ComparisonStatus,
  ParsedRow,
} from "@/types/dda";

export interface ComparableSubmissionInput {
  parsed_headers: string[];
  parsed_rows: ParsedRow[];
  row_key_column?: string;
}

const NON_NUMERIC_COL_HINTS = new Set([
  "keterangan",
  "catatan",
  "satuan",
  "sumber",
  "note",
  "notes",
  "remarks",
  "unit",
]);

function toFiniteNumber(val: number | string | null | undefined): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const cleaned = val.trim().replace(/\./g, "").replace(",", ".");
    if (cleaned !== "" && !Number.isNaN(Number(cleaned))) {
      return Number(cleaned);
    }
  }
  return null;
}

/**
 * Cek apakah sebuah kolom memiliki minimal 1 nilai angka di baris-baris submission.
 * Ini mencegah kolom teks murni seperti "Keterangan" / "Satuan" mengotori tabel perbandingan YoY.
 */
function hasNumericDataInColumn(rows: ParsedRow[], colName: string): boolean {
  for (const r of rows) {
    if (toFiniteNumber(r.values?.[colName]) !== null) {
      return true;
    }
  }
  return false;
}

export function compareTables(
  baseSubmission: ComparableSubmissionInput,
  targetSubmission: ComparableSubmissionInput,
  thresholdPct = 30
): ComparisonResult {
  const safeThreshold =
    Number.isFinite(thresholdPct) && thresholdPct >= 0 ? thresholdPct : 30;

  const baseKeyColNorm = normalizeColName(baseSubmission.row_key_column ?? "");
  const targetKeyColNorm = normalizeColName(targetSubmission.row_key_column ?? "");

  const extractColumns = (
    sub: ComparableSubmissionInput,
    keyColNorm: string
  ): string[] => {
    const set = new Set<string>();
    for (const h of sub.parsed_headers ?? []) {
      const norm = normalizeColName(h);
      if (norm && norm !== keyColNorm) {
        set.add(h);
      }
    }
    for (const row of sub.parsed_rows ?? []) {
      for (const col of Object.keys(row.values ?? {})) {
        const norm = normalizeColName(col);
        if (norm && norm !== keyColNorm) {
          set.add(col);
        }
      }
    }
    return Array.from(set);
  };

  const baseCols = extractColumns(baseSubmission, baseKeyColNorm);
  const targetCols = extractColumns(targetSubmission, targetKeyColNorm);

  const targetColMap = new Map<string, string>();
  for (const col of targetCols) {
    const norm = normalizeColName(col);
    if (norm && !targetColMap.has(norm)) {
      targetColMap.set(norm, col);
    }
  }

  const candidatePairs: Array<{
    columnKey: string;
    displayColumn: string;
    baseColumnName: string;
    targetColumnName: string;
  }> = [];

  for (const baseCol of baseCols) {
    const norm = normalizeColName(baseCol);
    if (!norm) continue;
    const matchedTarget = targetColMap.get(norm);
    if (matchedTarget) {
      const displayCol = baseCol.includes("/")
        ? baseCol.split("/")[0].trim()
        : baseCol;
      candidatePairs.push({
        columnKey: norm,
        displayColumn: displayCol,
        baseColumnName: baseCol,
        targetColumnName: matchedTarget,
      });
    }
  }

  // Fallback jika urutan kolom sama namun bahasa benar-benar berbeda tanpa '/'
  if (candidatePairs.length === 0 && baseCols.length > 0 && targetCols.length > 0) {
    const len = Math.min(baseCols.length, targetCols.length);
    for (let i = 0; i < len; i++) {
      candidatePairs.push({
        columnKey: normalizeColName(baseCols[i]) || `col_${i}`,
        displayColumn: baseCols[i],
        baseColumnName: baseCols[i],
        targetColumnName: targetCols[i],
      });
    }
  }

  // Saring kolom teks non-angka (Keterangan, Catatan, Satuan) yang tidak punya nilai numerik
  const matchedColPairs = candidatePairs.filter((pair) => {
    const hasNumeric =
      hasNumericDataInColumn(baseSubmission.parsed_rows ?? [], pair.baseColumnName) ||
      hasNumericDataInColumn(targetSubmission.parsed_rows ?? [], pair.targetColumnName);
    if (hasNumeric) return true;
    return !NON_NUMERIC_COL_HINTS.has(pair.columnKey);
  });

  // 2. Indeks baris kedua tahun menggunakan normalizeRowKey
  const baseRowMap = new Map<string, ParsedRow>();
  const orderedKeys: string[] = [];

  for (const row of baseSubmission.parsed_rows ?? []) {
    const key = row.key
      ? normalizeRowKey(row.key) || row.key
      : normalizeRowKey(row.raw_key);
    if (!key) continue;
    if (!baseRowMap.has(key)) {
      baseRowMap.set(key, row);
      orderedKeys.push(key);
    }
  }

  const targetRowMap = new Map<string, ParsedRow>();
  for (const row of targetSubmission.parsed_rows ?? []) {
    const key = row.key
      ? normalizeRowKey(row.key) || row.key
      : normalizeRowKey(row.raw_key);
    if (!key) continue;
    if (!targetRowMap.has(key)) {
      targetRowMap.set(key, row);
      if (!baseRowMap.has(key)) {
        orderedKeys.push(key);
      }
    }
  }

  let matchedRowKeys = 0;
  let newRowsCount = 0;
  let removedRowsCount = 0;

  for (const key of orderedKeys) {
    const inBase = baseRowMap.has(key);
    const inTarget = targetRowMap.has(key);
    if (inBase && inTarget) matchedRowKeys += 1;
    else if (!inBase && inTarget) newRowsCount += 1;
    else if (inBase && !inTarget) removedRowsCount += 1;
  }

  const allCells: ComparisonCellItem[] = [];
  const columnMetas: ColumnComparisonMeta[] = [];

  let totalComparableCount = 0;
  let identicalComparableCount = 0;
  let anomalyHighCount = 0;
  let anomalyLowCount = 0;
  let missingDataCount = 0;
  let normalCount = 0;

  for (const colPair of matchedColPairs) {
    const colCells: ComparisonCellItem[] = [];
    let colComparable = 0;
    let colIdentical = 0;
    let colAnomalies = 0;
    let colMissing = 0;

    for (const rowKey of orderedKeys) {
      const baseRow = baseRowMap.get(rowKey);
      const targetRow = targetRowMap.get(rowKey);

      const displayKey = (baseRow?.raw_key || targetRow?.raw_key || rowKey)
        .replace(/^\d+[\s.):_-]+/g, "")
        .replace(/^(kecamatan|kec\.?|kelurahan|kel\.?|desa)\s+/i, "")
        .split("/")[0]
        .trim();

      const valOld = baseRow
        ? toFiniteNumber(baseRow.values?.[colPair.baseColumnName])
        : null;
      const valNew = targetRow
        ? toFiniteNumber(targetRow.values?.[colPair.targetColumnName])
        : null;

      let status: ComparisonStatus = "NORMAL";
      let diff: number | null = null;
      let pctChange: number | null = null;
      let isIdenticalValue = false;

      if (!baseRow && targetRow) {
        status = "NEW_ROW";
      } else if (baseRow && !targetRow) {
        status = "REMOVED_ROW";
      } else if (
        valOld !== null &&
        valOld > 0 &&
        (valNew === null || valNew === 0)
      ) {
        status = "MISSING_DATA";
        diff = (valNew ?? 0) - valOld;
        pctChange = -100;
        colMissing += 1;
        missingDataCount += 1;
      } else if (valOld === null && valNew !== null && valNew > 0) {
        diff = valNew;
        pctChange = 100;
        status = Math.abs(pctChange) > safeThreshold ? "ANOMALY_HIGH" : "NORMAL";
        if (status === "ANOMALY_HIGH") {
          colAnomalies += 1;
          anomalyHighCount += 1;
        } else {
          normalCount += 1;
        }
      } else if (valOld !== null && valNew !== null) {
        diff = Number((valNew - valOld).toFixed(4));
        if (valOld === 0 && valNew === 0) {
          pctChange = 0;
          status = "NORMAL";
          normalCount += 1;
        } else if (valOld === 0 && valNew !== 0) {
          pctChange = 100;
          status =
            Math.abs(pctChange) > safeThreshold ? "ANOMALY_HIGH" : "NORMAL";
          if (status === "ANOMALY_HIGH") {
            colAnomalies += 1;
            anomalyHighCount += 1;
          } else {
            normalCount += 1;
          }
        } else {
          pctChange = Number(
            (((valNew - valOld) / Math.abs(valOld)) * 100).toFixed(2)
          );
          colComparable += 1;
          totalComparableCount += 1;

          if (valOld === valNew) {
            isIdenticalValue = true;
            colIdentical += 1;
            identicalComparableCount += 1;
          }

          if (pctChange > safeThreshold) {
            status = "ANOMALY_HIGH";
            colAnomalies += 1;
            anomalyHighCount += 1;
          } else if (pctChange < -safeThreshold) {
            status = "ANOMALY_LOW";
            colAnomalies += 1;
            anomalyLowCount += 1;
          } else {
            status = "NORMAL";
            normalCount += 1;
          }
        }
      } else {
        status = "NORMAL";
      }

      colCells.push({
        rowKey,
        displayKey: displayKey || rowKey,
        baseRawKey: baseRow?.raw_key ?? null,
        targetRawKey: targetRow?.raw_key ?? null,
        columnKey: colPair.columnKey,
        displayColumn: colPair.displayColumn,
        baseColumnName: colPair.baseColumnName,
        targetColumnName: colPair.targetColumnName,
        valOld,
        valNew,
        diff,
        pctChange,
        status,
        isIdenticalValue,
      });
    }

    const colIdenticalPct =
      colComparable > 0
        ? Number(((colIdentical / colComparable) * 100).toFixed(1))
        : 0;
    const isColCopyPaste = colComparable >= 3 && colIdenticalPct >= 90;

    if (isColCopyPaste) {
      for (const cell of colCells) {
        if (cell.isIdenticalValue && cell.status === "NORMAL") {
          cell.status = "IDENTICAL_COPY";
          normalCount = Math.max(0, normalCount - 1);
        }
      }
    }

    columnMetas.push({
      columnKey: colPair.columnKey,
      displayColumn: colPair.displayColumn,
      baseColumnName: colPair.baseColumnName,
      targetColumnName: colPair.targetColumnName,
      comparableCount: colComparable,
      identicalCount: colIdentical,
      identicalPct: colIdenticalPct,
      isCopyPasteSuspected: isColCopyPaste,
      anomalyCount: colAnomalies,
      missingCount: colMissing,
    });

    allCells.push(...colCells);
  }

  const identicalPct =
    totalComparableCount > 0
      ? Number(((identicalComparableCount / totalComparableCount) * 100).toFixed(1))
      : 0;
  const copyPasteColumns = columnMetas
    .filter((m) => m.isCopyPasteSuspected)
    .map((m) => m.displayColumn);
  const isCopyPasteSuspected =
    (totalComparableCount >= 3 && identicalPct >= 90) ||
    copyPasteColumns.length > 0;

  return {
    thresholdPct: safeThreshold,
    matchedColumns: columnMetas,
    rows: allCells,
    summary: {
      totalRows: orderedKeys.length,
      matchedRowKeys,
      newRowsCount,
      removedRowsCount,
      anomalyHighCount,
      anomalyLowCount,
      anomalyCount: anomalyHighCount + anomalyLowCount,
      missingDataCount,
      normalCount,
      identicalComparableCount,
      totalComparableCount,
      identicalPct,
      isCopyPasteSuspected,
      copyPasteColumns,
    },
  };
}
