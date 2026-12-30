import { randomUUID } from "crypto";
import { generateAccessCode, slugify } from "@/lib/constants";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import { getDemoStore } from "@/lib/demo-store";
import type {
  DdaTable,
  DdaYear,
  IndesignStatus,
  MasterImportRow,
  OpdAgency,
  ParsedRow,
  SimdasiStatus,
  TableSifat,
  TableSubmission,
} from "@/types/dda";

type DbRow = Record<string, unknown>;

function isNeonBackendEnabled(): boolean {
  return isDatabaseConfigured();
}

function toIso(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

function parseJsonArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[];
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapYear(row: DbRow): DdaYear {
  return {
    id: String(row.id),
    year: Number(row.year),
    label: String(row.label ?? ""),
    is_active: Boolean(row.is_active),
    created_at: toIso(row.created_at),
  };
}

function mapAgency(row: DbRow): OpdAgency {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    slug: String(row.slug ?? ""),
    access_code: String(row.access_code ?? ""),
    pic_name: String(row.pic_name ?? ""),
    pic_whatsapp: String(row.pic_whatsapp ?? ""),
    is_active: Boolean(row.is_active),
    created_at: toIso(row.created_at),
  };
}

function mapTable(row: DbRow): DdaTable {
  return {
    id: String(row.id),
    year_id: String(row.year_id),
    opd_id: String(row.opd_id),
    no_tabel: String(row.no_tabel ?? ""),
    bab: Number(row.bab ?? 1),
    judul: String(row.judul ?? ""),
    is_wajib: Boolean(row.is_wajib),
    sifat: (row.sifat as TableSifat) ?? "Desentralisasi",
    status_indesign: (row.status_indesign as IndesignStatus) ?? "Belum Dientri",
    status_simdasi: (row.status_simdasi as SimdasiStatus) ?? "Belum Dientri",
    pj_cek_data: String(row.pj_cek_data ?? ""),
    hasil_pengecekan: String(row.hasil_pengecekan ?? ""),
    hasil_desk_fgd: String(row.hasil_desk_fgd ?? ""),
    keterangan: String(row.keterangan ?? ""),
    updated_at: toIso(row.updated_at),
  };
}

function mapSubmission(row: DbRow): TableSubmission {
  return {
    id: String(row.id),
    dda_table_id: String(row.dda_table_id),
    year_id: String(row.year_id),
    opd_id: String(row.opd_id),
    pic_name: String(row.pic_name ?? ""),
    pic_whatsapp: String(row.pic_whatsapp ?? ""),
    file_name: String(row.file_name ?? ""),
    sheet_name: String(row.sheet_name ?? ""),
    storage_path: String(row.storage_path ?? ""),
    row_key_column: String(row.row_key_column ?? ""),
    parsed_headers: parseJsonArray<string>(row.parsed_headers),
    parsed_rows: parseJsonArray<ParsedRow>(row.parsed_rows),
    is_active_version: Boolean(row.is_active_version),
    uploaded_at: toIso(row.uploaded_at),
  };
}

function sortByNoTabel(a: { no_tabel: string }, b: { no_tabel: string }): number {
  const pa = a.no_tabel.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.no_tabel.split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return a.no_tabel.localeCompare(b.no_tabel);
}

// =============================================================================
// 1. PORTAL DINAS (POLA B — VALIDASI ACCESS_CODE DI SERVER)
// =============================================================================

export async function verifyOpdAccess(
  rawCode: string,
  slug?: string,
  yearId?: string
): Promise<{
  agency: OpdAgency;
  years: DdaYear[];
  selectedYear: DdaYear | null;
  tables: DdaTable[];
} | null> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return null;

  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    const agency = store.agencies.find(
      (a) =>
        a.is_active &&
        a.access_code.toUpperCase() === code &&
        (!slug || a.slug === slug)
    );
    if (!agency) return null;

    const years = [...store.years].sort((a, b) => b.year - a.year);
    const selectedYear =
      (yearId ? years.find((y) => y.id === yearId) : null) ??
      years.find((y) => y.is_active) ??
      years[0] ??
      null;

    const tables = store.tables
      .filter(
        (t) =>
          t.opd_id === agency.id &&
          (!selectedYear || t.year_id === selectedYear.id)
      )
      .sort(sortByNoTabel)
      .map((t) => {
        const sub =
          store.submissions.find(
            (s) => s.dda_table_id === t.id && s.is_active_version
          ) ?? null;
        return {
          ...t,
          opd_name: agency.name,
          opd_slug: agency.slug,
          has_submission: Boolean(sub),
          latest_submission: sub
            ? {
                id: sub.id,
                file_name: sub.file_name,
                sheet_name: sub.sheet_name,
                pic_name: sub.pic_name,
                pic_whatsapp: sub.pic_whatsapp,
                uploaded_at: sub.uploaded_at,
              }
            : null,
        };
      });

    return { agency, years, selectedYear, tables };
  }

  const sql = getDb();

  const agencyRows = slug
    ? ((await sql`
        SELECT * FROM public.opd_agencies
        WHERE UPPER(access_code) = ${code} AND slug = ${slug} AND is_active = TRUE
        LIMIT 1
      `) as DbRow[])
    : ((await sql`
        SELECT * FROM public.opd_agencies
        WHERE UPPER(access_code) = ${code} AND is_active = TRUE
        LIMIT 1
      `) as DbRow[]);

  if (agencyRows.length === 0) return null;
  const agency = mapAgency(agencyRows[0]);

  const yearsRows = (await sql`
    SELECT * FROM public.dda_years ORDER BY year DESC
  `) as DbRow[];
  const years = yearsRows.map(mapYear);

  const selectedYear =
    (yearId ? years.find((y) => y.id === yearId) : null) ??
    years.find((y) => y.is_active) ??
    years[0] ??
    null;

  if (!selectedYear) {
    return { agency, years, selectedYear: null, tables: [] };
  }

  const [tablesRows, subsRows] = await Promise.all([
    sql`
      SELECT * FROM public.dda_tables
      WHERE opd_id = ${agency.id}::uuid AND year_id = ${selectedYear.id}::uuid
    ` as Promise<DbRow[]>,
    sql`
      SELECT id, dda_table_id, file_name, sheet_name, pic_name, pic_whatsapp, uploaded_at
      FROM public.table_submissions
      WHERE opd_id = ${agency.id}::uuid
        AND year_id = ${selectedYear.id}::uuid
        AND is_active_version = TRUE
    ` as Promise<DbRow[]>,
  ]);

  const subMap = new Map<string, DbRow>();
  for (const s of subsRows) {
    subMap.set(String(s.dda_table_id), s);
  }

  const tables: DdaTable[] = tablesRows
    .map(mapTable)
    .sort(sortByNoTabel)
    .map((t) => {
      const sub = subMap.get(t.id) ?? null;
      return {
        ...t,
        opd_name: agency.name,
        opd_slug: agency.slug,
        has_submission: Boolean(sub),
        latest_submission: sub
          ? {
              id: String(sub.id),
              file_name: String(sub.file_name ?? ""),
              sheet_name: String(sub.sheet_name ?? ""),
              pic_name: String(sub.pic_name ?? ""),
              pic_whatsapp: String(sub.pic_whatsapp ?? ""),
              uploaded_at: toIso(sub.uploaded_at),
            }
          : null,
      };
    });

  return { agency, years, selectedYear, tables };
}

export async function getPreviousYearSubmissionForPortal(
  accessCode: string,
  ddaTableId: string,
  slug?: string
): Promise<{
  baseYear: number;
  targetYear: number;
  noTabel: string;
  baseSubmission: TableSubmission;
} | null> {
  const verified = await verifyOpdAccess(accessCode, slug);
  if (!verified) return null;

  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    const targetTable = store.tables.find(
      (t) => t.id === ddaTableId && t.opd_id === verified.agency.id
    );
    if (!targetTable) return null;

    const targetYearObj = store.years.find((y) => y.id === targetTable.year_id);
    if (!targetYearObj) return null;

    const prevYears = store.years
      .filter((y) => y.year < targetYearObj.year)
      .sort((a, b) => b.year - a.year);

    for (const py of prevYears) {
      const prevTable = store.tables.find(
        (t) => t.year_id === py.id && t.no_tabel === targetTable.no_tabel
      );
      if (!prevTable) continue;
      const sub = store.submissions.find(
        (s) => s.dda_table_id === prevTable.id && s.is_active_version
      );
      if (sub) {
        return {
          baseYear: py.year,
          targetYear: targetYearObj.year,
          noTabel: targetTable.no_tabel,
          baseSubmission: sub,
        };
      }
    }
    return null;
  }

  const sql = getDb();
  const targetRows = (await sql`
    SELECT * FROM public.dda_tables
    WHERE id = ${ddaTableId}::uuid AND opd_id = ${verified.agency.id}::uuid
    LIMIT 1
  `) as DbRow[];
  if (targetRows.length === 0) return null;

  const targetTable = mapTable(targetRows[0]);
  const targetYearObj = verified.years.find((y) => y.id === targetTable.year_id);
  if (!targetYearObj) return null;

  const prevRows = (await sql`
    SELECT s.*, y.year AS base_year
    FROM public.table_submissions s
    JOIN public.dda_tables t ON t.id = s.dda_table_id
    JOIN public.dda_years y ON y.id = t.year_id
    WHERE t.no_tabel = ${targetTable.no_tabel}
      AND y.year < ${targetYearObj.year}
      AND s.is_active_version = TRUE
    ORDER BY y.year DESC, s.uploaded_at DESC
    LIMIT 1
  `) as DbRow[];

  if (prevRows.length === 0) return null;

  return {
    baseYear: Number(prevRows[0].base_year),
    targetYear: targetYearObj.year,
    noTabel: targetTable.no_tabel,
    baseSubmission: mapSubmission(prevRows[0]),
  };
}

export interface SaveSubmissionInput {
  dda_table_id: string;
  year_id: string;
  opd_id: string;
  opd_slug: string;
  year_number: number;
  pic_name: string;
  pic_whatsapp: string;
  file_name: string;
  sheet_name: string;
  row_key_column: string;
  parsed_headers: string[];
  parsed_rows: ParsedRow[];
  fileBuffer?: Uint8Array;
  fileContentType?: string;
}

export async function saveTableSubmission(
  input: SaveSubmissionInput
): Promise<{ submission: TableSubmission; storageWarning?: string }> {
  const safeFileName = input.file_name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const timestamp = Date.now();
  const storagePath = `db/${input.year_number}/${input.opd_slug}/${timestamp}_${safeFileName}`;
  const mimeType =
    input.fileContentType ||
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    for (const s of store.submissions) {
      if (s.dda_table_id === input.dda_table_id) {
        s.is_active_version = false;
      }
    }
    const created: TableSubmission = {
      id: randomUUID(),
      dda_table_id: input.dda_table_id,
      year_id: input.year_id,
      opd_id: input.opd_id,
      pic_name: input.pic_name,
      pic_whatsapp: input.pic_whatsapp,
      file_name: input.file_name,
      sheet_name: input.sheet_name,
      storage_path: storagePath,
      row_key_column: input.row_key_column,
      parsed_headers: input.parsed_headers,
      parsed_rows: input.parsed_rows,
      is_active_version: true,
      uploaded_at: new Date().toISOString(),
    };
    store.submissions.push(created);

    if (input.fileBuffer && input.fileBuffer.byteLength > 0) {
      store.fileBuffers[created.id] = {
        buffer: input.fileBuffer,
        contentType: mimeType,
      };
    }

    const ag = store.agencies.find((a) => a.id === input.opd_id);
    if (ag) {
      if (input.pic_name) ag.pic_name = input.pic_name;
      if (input.pic_whatsapp) ag.pic_whatsapp = input.pic_whatsapp;
    }

    return { submission: created };
  }

  const sql = getDb();
  const submissionId = randomUUID();
  const headersJson = JSON.stringify(input.parsed_headers);
  const rowsJson = JSON.stringify(input.parsed_rows);
  const hasFile = Boolean(input.fileBuffer && input.fileBuffer.byteLength > 0);
  const fileBase64 = hasFile
    ? Buffer.from(input.fileBuffer!).toString("base64")
    : "";

  const txQueries = [
    sql`
      UPDATE public.table_submissions
      SET is_active_version = FALSE
      WHERE dda_table_id = ${input.dda_table_id}::uuid
        AND is_active_version = TRUE
    `,
    sql`
      INSERT INTO public.table_submissions (
        id, dda_table_id, year_id, opd_id, pic_name, pic_whatsapp,
        file_name, sheet_name, storage_path, row_key_column,
        parsed_headers, parsed_rows, is_active_version
      )
      VALUES (
        ${submissionId}::uuid,
        ${input.dda_table_id}::uuid,
        ${input.year_id}::uuid,
        ${input.opd_id}::uuid,
        ${input.pic_name},
        ${input.pic_whatsapp},
        ${input.file_name},
        ${input.sheet_name},
        ${hasFile ? storagePath : ""},
        ${input.row_key_column},
        ${headersJson}::jsonb,
        ${rowsJson}::jsonb,
        TRUE
      )
      RETURNING *
    `,
  ];

  if (hasFile) {
    txQueries.push(sql`
      INSERT INTO public.submission_files (submission_id, mime_type, file_size, file_bytes)
      VALUES (
        ${submissionId}::uuid,
        ${mimeType},
        ${input.fileBuffer!.byteLength},
        decode(${fileBase64}, 'base64')
      )
      ON CONFLICT (submission_id) DO UPDATE SET
        mime_type = EXCLUDED.mime_type,
        file_size = EXCLUDED.file_size,
        file_bytes = EXCLUDED.file_bytes
    `);
  }

  if (input.pic_name || input.pic_whatsapp) {
    txQueries.push(sql`
      UPDATE public.opd_agencies
      SET
        pic_name = COALESCE(NULLIF(${input.pic_name}, ''), pic_name),
        pic_whatsapp = COALESCE(NULLIF(${input.pic_whatsapp}, ''), pic_whatsapp)
      WHERE id = ${input.opd_id}::uuid
    `);
  }

  const results = (await sql.transaction(txQueries)) as DbRow[][];
  const insertedRow = results[1]?.[0];
  if (!insertedRow) {
    throw new Error("Gagal menyimpan data unggahan ke Neon PostgreSQL.");
  }

  return { submission: mapSubmission(insertedRow) };
}

export async function listSubmissionsForTable(
  ddaTableId: string
): Promise<TableSubmission[]> {
  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    return store.submissions
      .filter((s) => s.dda_table_id === ddaTableId)
      .sort(
        (a, b) =>
          new Date(b.uploaded_at).getTime() - new Date(a.uploaded_at).getTime()
      );
  }

  const sql = getDb();
  const rows = (await sql`
    SELECT * FROM public.table_submissions
    WHERE dda_table_id = ${ddaTableId}::uuid
    ORDER BY uploaded_at DESC
  `) as DbRow[];
  return rows.map(mapSubmission);
}

export async function getSubmissionDownloadInfo(submissionId: string): Promise<{
  submission: TableSubmission;
  buffer?: Uint8Array;
  contentType?: string;
} | null> {
  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    const sub = store.submissions.find((s) => s.id === submissionId);
    if (!sub) return null;
    const saved = store.fileBuffers[sub.id];
    return {
      submission: sub,
      buffer: saved?.buffer,
      contentType: saved?.contentType,
    };
  }

  const sql = getDb();
  const [subRows, fileRows] = await Promise.all([
    sql`
      SELECT * FROM public.table_submissions
      WHERE id = ${submissionId}::uuid
      LIMIT 1
    ` as Promise<DbRow[]>,
    sql`
      SELECT mime_type, encode(file_bytes, 'base64') AS file_base64
      FROM public.submission_files
      WHERE submission_id = ${submissionId}::uuid
      LIMIT 1
    ` as Promise<DbRow[]>,
  ]);

  if (subRows.length === 0) return null;
  const submission = mapSubmission(subRows[0]);

  if (fileRows.length > 0 && typeof fileRows[0].file_base64 === "string") {
    const buf = Buffer.from(fileRows[0].file_base64, "base64");
    return {
      submission,
      buffer: new Uint8Array(buf),
      contentType: String(
        fileRows[0].mime_type ||
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      ),
    };
  }

  return { submission };
}

// =============================================================================
// 2. ADMIN IPDS — MONITORING, FGD, IMPORT MASTER, KOMPARASI, KELOLA TAHUN/OPD
// =============================================================================

export async function getAdminOverview(requestedYearId?: string) {
  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    const years = [...store.years].sort((a, b) => b.year - a.year);
    const activeYear =
      (requestedYearId ? years.find((y) => y.id === requestedYearId) : null) ??
      years.find((y) => y.is_active) ??
      years[0] ??
      null;

    const agencyMap = new Map(store.agencies.map((a) => [a.id, a]));

    const tables: DdaTable[] = store.tables
      .filter((t) => !activeYear || t.year_id === activeYear.id)
      .sort(sortByNoTabel)
      .map((t) => {
        const ag = agencyMap.get(t.opd_id);
        const sub =
          store.submissions.find(
            (s) => s.dda_table_id === t.id && s.is_active_version
          ) ?? null;
        return {
          ...t,
          opd_name: ag?.name ?? "OPD Tidak Diketahui",
          opd_slug: ag?.slug ?? "",
          has_submission: Boolean(sub),
          latest_submission: sub
            ? {
                id: sub.id,
                file_name: sub.file_name,
                sheet_name: sub.sheet_name,
                pic_name: sub.pic_name,
                pic_whatsapp: sub.pic_whatsapp,
                uploaded_at: sub.uploaded_at,
              }
            : null,
        };
      });

    return {
      mode: "demo" as const,
      years,
      selectedYear: activeYear,
      agencies: [...store.agencies].sort((a, b) => a.name.localeCompare(b.name)),
      tables,
      stats: computeStats(tables),
    };
  }

  const sql = getDb();

  const [yearsRows, agenciesRows] = await Promise.all([
    sql`SELECT * FROM public.dda_years ORDER BY year DESC` as Promise<DbRow[]>,
    sql`SELECT * FROM public.opd_agencies ORDER BY name ASC` as Promise<DbRow[]>,
  ]);

  const years = yearsRows.map(mapYear);
  const agencies = agenciesRows.map(mapAgency);
  const agencyMap = new Map(agencies.map((a) => [a.id, a]));

  const selectedYear =
    (requestedYearId ? years.find((y) => y.id === requestedYearId) : null) ??
    years.find((y) => y.is_active) ??
    years[0] ??
    null;

  if (!selectedYear) {
    return {
      mode: "neon" as const,
      years,
      selectedYear: null,
      agencies,
      tables: [] as DdaTable[],
      stats: computeStats([]),
    };
  }

  const [tablesRows, subsRows] = await Promise.all([
    sql`
      SELECT * FROM public.dda_tables
      WHERE year_id = ${selectedYear.id}::uuid
    ` as Promise<DbRow[]>,
    sql`
      SELECT id, dda_table_id, file_name, sheet_name, pic_name, pic_whatsapp, uploaded_at
      FROM public.table_submissions
      WHERE year_id = ${selectedYear.id}::uuid AND is_active_version = TRUE
    ` as Promise<DbRow[]>,
  ]);

  const subMap = new Map<string, DbRow>();
  for (const s of subsRows) {
    subMap.set(String(s.dda_table_id), s);
  }

  const tables: DdaTable[] = tablesRows
    .map(mapTable)
    .sort(sortByNoTabel)
    .map((t) => {
      const ag = agencyMap.get(t.opd_id);
      const sub = subMap.get(t.id) ?? null;
      return {
        ...t,
        opd_name: ag?.name ?? "OPD Tidak Diketahui",
        opd_slug: ag?.slug ?? "",
        has_submission: Boolean(sub),
        latest_submission: sub
          ? {
              id: String(sub.id),
              file_name: String(sub.file_name ?? ""),
              sheet_name: String(sub.sheet_name ?? ""),
              pic_name: String(sub.pic_name ?? ""),
              pic_whatsapp: String(sub.pic_whatsapp ?? ""),
              uploaded_at: toIso(sub.uploaded_at),
            }
          : null,
      };
    });

  return {
    mode: "neon" as const,
    years,
    selectedYear,
    agencies,
    tables,
    stats: computeStats(tables),
  };
}

function computeStats(tables: DdaTable[]) {
  const totalTables = tables.length;
  const uploadedCount = tables.filter((t) => t.has_submission).length;
  const indesignDoneCount = tables.filter(
    (t) => t.status_indesign === "Sudah Dientri"
  ).length;
  const wajibTables = tables.filter((t) => t.is_wajib);
  const wajibDoneCount = wajibTables.filter(
    (t) => t.status_indesign === "Sudah Dientri"
  ).length;

  return {
    totalTables,
    uploadedCount,
    indesignDoneCount,
    wajibTotalCount: wajibTables.length,
    wajibDoneCount,
  };
}

export async function createDdaTable(input: {
  year_id: string;
  opd_id: string;
  no_tabel: string;
  bab: number;
  judul: string;
  is_wajib?: boolean;
  sifat?: TableSifat;
  pj_cek_data?: string;
  keterangan?: string;
}): Promise<DdaTable> {
  const noTabel = input.no_tabel.trim();
  const judul = input.judul.trim();
  if (!noTabel || !judul) {
    throw new Error("Nomor tabel dan judul tabel wajib diisi.");
  }

  const safeBab = Math.min(13, Math.max(1, input.bab));
  const safeSifat: TableSifat = input.sifat ?? "Desentralisasi";
  const pj = input.pj_cek_data?.trim() ?? "";
  const ket = input.keterangan?.trim() ?? "";

  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    if (
      store.tables.some(
        (t) => t.year_id === input.year_id && t.no_tabel === noTabel
      )
    ) {
      throw new Error(`Nomor tabel ${noTabel} sudah ada pada tahun ini.`);
    }
    const created: DdaTable = {
      id: randomUUID(),
      year_id: input.year_id,
      opd_id: input.opd_id,
      no_tabel: noTabel,
      bab: safeBab,
      judul,
      is_wajib: Boolean(input.is_wajib),
      sifat: safeSifat,
      status_indesign: "Belum Dientri",
      status_simdasi: "Belum Dientri",
      pj_cek_data: pj,
      hasil_pengecekan: "",
      hasil_desk_fgd: "",
      keterangan: ket,
      updated_at: new Date().toISOString(),
    };
    store.tables.push(created);
    return created;
  }

  const sql = getDb();
  const rows = (await sql`
    INSERT INTO public.dda_tables (
      year_id, opd_id, no_tabel, bab, judul, is_wajib, sifat,
      status_indesign, status_simdasi, pj_cek_data,
      hasil_pengecekan, hasil_desk_fgd, keterangan
    )
    VALUES (
      ${input.year_id}::uuid,
      ${input.opd_id}::uuid,
      ${noTabel},
      ${safeBab},
      ${judul},
      ${Boolean(input.is_wajib)},
      ${safeSifat},
      'Belum Dientri',
      'Belum Dientri',
      ${pj},
      '',
      '',
      ${ket}
    )
    RETURNING *
  `) as DbRow[];

  if (rows.length === 0) {
    throw new Error("Gagal menambahkan tabel DDA baru.");
  }
  return mapTable(rows[0]);
}

export async function deleteDdaTable(id: string): Promise<void> {
  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    const idx = store.tables.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error("Tabel DDA tidak ditemukan.");
    store.tables.splice(idx, 1);
    store.submissions = store.submissions.filter((s) => s.dda_table_id !== id);
    return;
  }

  const sql = getDb();
  const rows = (await sql`
    DELETE FROM public.dda_tables WHERE id = ${id}::uuid RETURNING id
  `) as DbRow[];
  if (rows.length === 0) {
    throw new Error("Tabel DDA tidak ditemukan.");
  }
}

export async function updateDdaTable(
  id: string,
  patch: Partial<{
    status_indesign: IndesignStatus;
    status_simdasi: SimdasiStatus;
    pj_cek_data: string;
    hasil_pengecekan: string;
    hasil_desk_fgd: string;
    keterangan: string;
    is_wajib: boolean;
    sifat: TableSifat;
    judul: string;
    opd_id: string;
  }>
): Promise<DdaTable> {
  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    const target = store.tables.find((t) => t.id === id);
    if (!target) throw new Error("Tabel DDA tidak ditemukan.");
    Object.assign(target, patch, { updated_at: new Date().toISOString() });
    return target;
  }

  const allowedKeys = [
    "status_indesign",
    "status_simdasi",
    "pj_cek_data",
    "hasil_pengecekan",
    "hasil_desk_fgd",
    "keterangan",
    "is_wajib",
    "sifat",
    "judul",
    "opd_id",
  ] as const;

  const setClauses: string[] = [];
  const params: unknown[] = [];

  for (const key of allowedKeys) {
    if (patch[key] !== undefined) {
      params.push(patch[key]);
      const cast = key === "opd_id" ? "::uuid" : "";
      setClauses.push(`${key} = $${params.length}${cast}`);
    }
  }

  const sql = getDb();
  if (setClauses.length === 0) {
    const rows = (await sql`
      SELECT * FROM public.dda_tables WHERE id = ${id}::uuid LIMIT 1
    `) as DbRow[];
    if (rows.length === 0) throw new Error("Tabel DDA tidak ditemukan.");
    return mapTable(rows[0]);
  }

  params.push(id);
  const queryText = `UPDATE public.dda_tables SET ${setClauses.join(", ")} WHERE id = $${params.length}::uuid RETURNING *`;
  const rows = (await sql.query(queryText, params)) as DbRow[];

  if (rows.length === 0) {
    throw new Error("Tabel DDA tidak ditemukan.");
  }
  return mapTable(rows[0]);
}

export async function importMasterTables(
  yearId: string,
  rows: MasterImportRow[]
): Promise<{ imported: number; createdAgencies: number }> {
  if (rows.length === 0) return { imported: 0, createdAgencies: 0 };

  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    const yearObj = store.years.find((y) => y.id === yearId);
    const suffixYear = String(yearObj?.year ?? 2026).slice(-2);

    let createdAgencies = 0;
    let imported = 0;

    for (const r of rows) {
      let agency = store.agencies.find(
        (a) => a.name.toLowerCase() === r.sumber_opd.toLowerCase()
      );
      if (!agency) {
        const baseSlug =
          slugify(r.sumber_opd) || `opd-${store.agencies.length + 1}`;
        let uniqueSlug = baseSlug;
        let idx = 1;
        while (store.agencies.some((a) => a.slug === uniqueSlug)) {
          uniqueSlug = `${baseSlug}-${idx++}`;
        }

        let code = generateAccessCode(r.sumber_opd, suffixYear);
        while (store.agencies.some((a) => a.access_code === code)) {
          code = generateAccessCode(r.sumber_opd, suffixYear);
        }

        agency = {
          id: randomUUID(),
          name: r.sumber_opd,
          slug: uniqueSlug,
          access_code: code,
          pic_name: "",
          pic_whatsapp: "",
          is_active: true,
          created_at: new Date().toISOString(),
        };
        store.agencies.push(agency);
        createdAgencies += 1;
      }

      const existing = store.tables.find(
        (t) => t.year_id === yearId && t.no_tabel === r.no_tabel
      );
      if (existing) {
        existing.bab = r.bab;
        existing.judul = r.judul;
        existing.opd_id = agency.id;
        existing.is_wajib = r.is_wajib;
        existing.sifat = r.sifat;
        existing.status_indesign = r.status_indesign;
        existing.status_simdasi = r.status_simdasi;
        if (r.pj_cek_data) existing.pj_cek_data = r.pj_cek_data;
        if (r.hasil_pengecekan) existing.hasil_pengecekan = r.hasil_pengecekan;
        if (r.hasil_desk_fgd) existing.hasil_desk_fgd = r.hasil_desk_fgd;
        if (r.keterangan) existing.keterangan = r.keterangan;
        existing.updated_at = new Date().toISOString();
      } else {
        store.tables.push({
          id: randomUUID(),
          year_id: yearId,
          opd_id: agency.id,
          no_tabel: r.no_tabel,
          bab: r.bab,
          judul: r.judul,
          is_wajib: r.is_wajib,
          sifat: r.sifat,
          status_indesign: r.status_indesign,
          status_simdasi: r.status_simdasi,
          pj_cek_data: r.pj_cek_data,
          hasil_pengecekan: r.hasil_pengecekan,
          hasil_desk_fgd: r.hasil_desk_fgd,
          keterangan: r.keterangan,
          updated_at: new Date().toISOString(),
        });
      }
      imported += 1;
    }

    return { imported, createdAgencies };
  }

  const sql = getDb();
  const [yearRows, existingAgencyRows] = await Promise.all([
    sql`SELECT year FROM public.dda_years WHERE id = ${yearId}::uuid LIMIT 1` as Promise<
      DbRow[]
    >,
    sql`SELECT * FROM public.opd_agencies` as Promise<DbRow[]>,
  ]);

  const suffixYear = String(yearRows[0]?.year ?? 2026).slice(-2);

  const agencyByName = new Map<string, OpdAgency>();
  const usedSlugs = new Set<string>();
  const usedCodes = new Set<string>();

  for (const ag of existingAgencyRows.map(mapAgency)) {
    agencyByName.set(ag.name.toLowerCase(), ag);
    usedSlugs.add(ag.slug);
    usedCodes.add(ag.access_code);
  }

  let createdAgencies = 0;
  const upsertQueries = [];

  for (const r of rows) {
    let agency = agencyByName.get(r.sumber_opd.toLowerCase());
    if (!agency) {
      const baseSlug = slugify(r.sumber_opd) || `opd-${Date.now()}`;
      let uniqueSlug = baseSlug;
      let idx = 1;
      while (usedSlugs.has(uniqueSlug)) {
        uniqueSlug = `${baseSlug}-${idx++}`;
      }
      usedSlugs.add(uniqueSlug);

      let code = generateAccessCode(r.sumber_opd, suffixYear);
      while (usedCodes.has(code)) {
        code = generateAccessCode(r.sumber_opd, suffixYear);
      }
      usedCodes.add(code);

      const insertedAgRows = (await sql`
        INSERT INTO public.opd_agencies (name, slug, access_code, pic_name, pic_whatsapp, is_active)
        VALUES (${r.sumber_opd}, ${uniqueSlug}, ${code}, '', '', TRUE)
        RETURNING *
      `) as DbRow[];

      if (insertedAgRows.length === 0) {
        throw new Error(`Gagal membuat OPD ${r.sumber_opd}`);
      }
      agency = mapAgency(insertedAgRows[0]);
      agencyByName.set(agency.name.toLowerCase(), agency);
      createdAgencies += 1;
    }

    upsertQueries.push(sql`
      INSERT INTO public.dda_tables (
        year_id, opd_id, no_tabel, bab, judul, is_wajib, sifat,
        status_indesign, status_simdasi, pj_cek_data,
        hasil_pengecekan, hasil_desk_fgd, keterangan
      )
      VALUES (
        ${yearId}::uuid,
        ${agency.id}::uuid,
        ${r.no_tabel},
        ${r.bab},
        ${r.judul},
        ${r.is_wajib},
        ${r.sifat},
        ${r.status_indesign},
        ${r.status_simdasi},
        ${r.pj_cek_data},
        ${r.hasil_pengecekan},
        ${r.hasil_desk_fgd},
        ${r.keterangan}
      )
      ON CONFLICT (year_id, no_tabel) DO UPDATE SET
        opd_id = EXCLUDED.opd_id,
        bab = EXCLUDED.bab,
        judul = EXCLUDED.judul,
        is_wajib = EXCLUDED.is_wajib,
        sifat = EXCLUDED.sifat,
        status_indesign = EXCLUDED.status_indesign,
        status_simdasi = EXCLUDED.status_simdasi,
        pj_cek_data = COALESCE(NULLIF(EXCLUDED.pj_cek_data, ''), public.dda_tables.pj_cek_data),
        hasil_pengecekan = COALESCE(NULLIF(EXCLUDED.hasil_pengecekan, ''), public.dda_tables.hasil_pengecekan),
        hasil_desk_fgd = COALESCE(NULLIF(EXCLUDED.hasil_desk_fgd, ''), public.dda_tables.hasil_desk_fgd),
        keterangan = COALESCE(NULLIF(EXCLUDED.keterangan, ''), public.dda_tables.keterangan)
    `);
  }

  if (upsertQueries.length > 0) {
    await sql.transaction(upsertQueries);
  }

  return { imported: upsertQueries.length, createdAgencies };
}

export async function getComparisonContext(
  requestedNoTabel?: string,
  requestedBaseYearId?: string,
  requestedTargetYearId?: string
) {
  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    const years = [...store.years].sort((a, b) => a.year - b.year);
    const agencyMap = new Map(store.agencies.map((a) => [a.id, a]));

    const targetYear =
      (requestedTargetYearId
        ? years.find((y) => y.id === requestedTargetYearId)
        : null) ??
      years.find((y) => y.is_active) ??
      years[years.length - 1] ??
      null;

    const baseYear =
      (requestedBaseYearId
        ? years.find((y) => y.id === requestedBaseYearId)
        : null) ??
      years.filter((y) => !targetYear || y.year < targetYear.year).slice(-1)[0] ??
      years[0] ??
      null;

    const catalogMap = new Map<
      string,
      {
        no_tabel: string;
        bab: number;
        judul: string;
        opd_name: string;
        hasBaseSub: boolean;
        hasTargetSub: boolean;
        baseTableId: string | null;
        targetTableId: string | null;
      }
    >();

    for (const t of store.tables) {
      const hasSub = store.submissions.some(
        (s) => s.dda_table_id === t.id && s.is_active_version
      );
      const existing = catalogMap.get(t.no_tabel) ?? {
        no_tabel: t.no_tabel,
        bab: t.bab,
        judul: t.judul,
        opd_name: agencyMap.get(t.opd_id)?.name ?? "",
        hasBaseSub: false,
        hasTargetSub: false,
        baseTableId: null,
        targetTableId: null,
      };
      if (baseYear && t.year_id === baseYear.id) {
        existing.hasBaseSub = hasSub;
        existing.baseTableId = t.id;
      }
      if (targetYear && t.year_id === targetYear.id) {
        existing.hasTargetSub = hasSub;
        existing.targetTableId = t.id;
        existing.judul = t.judul;
        existing.opd_name = agencyMap.get(t.opd_id)?.name ?? existing.opd_name;
      }
      catalogMap.set(t.no_tabel, existing);
    }

    const catalog = Array.from(catalogMap.values()).sort(sortByNoTabel);
    const selectedNoTabel =
      requestedNoTabel && catalogMap.has(requestedNoTabel)
        ? requestedNoTabel
        : catalog.find((c) => c.hasBaseSub && c.hasTargetSub)?.no_tabel ??
          catalog[0]?.no_tabel ??
          "";

    const selectedEntry = catalogMap.get(selectedNoTabel) ?? null;
    const baseSubmission = selectedEntry?.baseTableId
      ? store.submissions.find(
          (s) =>
            s.dda_table_id === selectedEntry.baseTableId && s.is_active_version
        ) ?? null
      : null;
    const targetSubmission = selectedEntry?.targetTableId
      ? store.submissions.find(
          (s) =>
            s.dda_table_id === selectedEntry.targetTableId && s.is_active_version
        ) ?? null
      : null;

    return {
      years,
      baseYear,
      targetYear,
      catalog,
      selectedNoTabel,
      selectedEntry,
      baseSubmission,
      targetSubmission,
    };
  }

  const sql = getDb();
  const [yearsRows, agenciesRows] = await Promise.all([
    sql`SELECT * FROM public.dda_years ORDER BY year ASC` as Promise<DbRow[]>,
    sql`SELECT * FROM public.opd_agencies` as Promise<DbRow[]>,
  ]);

  const years = yearsRows.map(mapYear);
  const agencyMap = new Map(agenciesRows.map(mapAgency).map((a) => [a.id, a]));

  const targetYear =
    (requestedTargetYearId
      ? years.find((y) => y.id === requestedTargetYearId)
      : null) ??
    years.find((y) => y.is_active) ??
    years[years.length - 1] ??
    null;

  const baseYear =
    (requestedBaseYearId
      ? years.find((y) => y.id === requestedBaseYearId)
      : null) ??
    years.filter((y) => !targetYear || y.year < targetYear.year).slice(-1)[0] ??
    years[0] ??
    null;

  const relevantYearIds = Array.from(
    new Set(
      [baseYear?.id, targetYear?.id].filter((v): v is string => Boolean(v))
    )
  );

  const [tablesRows, activeSubsRows] =
    relevantYearIds.length > 0
      ? await Promise.all([
          sql`
            SELECT * FROM public.dda_tables
            WHERE year_id = ANY(${relevantYearIds}::uuid[])
          ` as Promise<DbRow[]>,
          sql`
            SELECT dda_table_id FROM public.table_submissions
            WHERE year_id = ANY(${relevantYearIds}::uuid[])
              AND is_active_version = TRUE
          ` as Promise<DbRow[]>,
        ])
      : [[], []];

  const subTableIdSet = new Set(
    activeSubsRows.map((s) => String(s.dda_table_id))
  );

  const catalogMap = new Map<
    string,
    {
      no_tabel: string;
      bab: number;
      judul: string;
      opd_name: string;
      hasBaseSub: boolean;
      hasTargetSub: boolean;
      baseTableId: string | null;
      targetTableId: string | null;
    }
  >();

  for (const t of tablesRows.map(mapTable)) {
    const hasSub = subTableIdSet.has(t.id);
    const existing = catalogMap.get(t.no_tabel) ?? {
      no_tabel: t.no_tabel,
      bab: t.bab,
      judul: t.judul,
      opd_name: agencyMap.get(t.opd_id)?.name ?? "",
      hasBaseSub: false,
      hasTargetSub: false,
      baseTableId: null,
      targetTableId: null,
    };
    if (baseYear && t.year_id === baseYear.id) {
      existing.hasBaseSub = hasSub;
      existing.baseTableId = t.id;
    }
    if (targetYear && t.year_id === targetYear.id) {
      existing.hasTargetSub = hasSub;
      existing.targetTableId = t.id;
      existing.judul = t.judul;
      existing.opd_name = agencyMap.get(t.opd_id)?.name ?? existing.opd_name;
    }
    catalogMap.set(t.no_tabel, existing);
  }

  const catalog = Array.from(catalogMap.values()).sort(sortByNoTabel);
  const selectedNoTabel =
    requestedNoTabel && catalogMap.has(requestedNoTabel)
      ? requestedNoTabel
      : catalog.find((c) => c.hasBaseSub && c.hasTargetSub)?.no_tabel ??
        catalog[0]?.no_tabel ??
        "";

  const selectedEntry = catalogMap.get(selectedNoTabel) ?? null;

  const [baseSubRows, targetSubRows] = await Promise.all([
    selectedEntry?.baseTableId
      ? (sql`
          SELECT * FROM public.table_submissions
          WHERE dda_table_id = ${selectedEntry.baseTableId}::uuid
            AND is_active_version = TRUE
          ORDER BY uploaded_at DESC
          LIMIT 1
        ` as Promise<DbRow[]>)
      : Promise.resolve([]),
    selectedEntry?.targetTableId
      ? (sql`
          SELECT * FROM public.table_submissions
          WHERE dda_table_id = ${selectedEntry.targetTableId}::uuid
            AND is_active_version = TRUE
          ORDER BY uploaded_at DESC
          LIMIT 1
        ` as Promise<DbRow[]>)
      : Promise.resolve([]),
  ]);

  const baseSubmission =
    baseSubRows.length > 0 ? mapSubmission(baseSubRows[0]) : null;
  const targetSubmission =
    targetSubRows.length > 0 ? mapSubmission(targetSubRows[0]) : null;

  return {
    years,
    baseYear,
    targetYear,
    catalog,
    selectedNoTabel,
    selectedEntry,
    baseSubmission,
    targetSubmission,
  };
}

export async function createDdaYear(input: {
  year: number;
  label: string;
  is_active: boolean;
  copyFromYearId?: string | null;
}): Promise<{ year: DdaYear; copiedCount: number }> {
  const cleanLabel =
    input.label || `Kabupaten Klaten Dalam Angka ${input.year}`;

  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    if (store.years.some((y) => y.year === input.year)) {
      throw new Error(`Tahun DDA ${input.year} sudah terdaftar.`);
    }
    if (input.is_active) {
      for (const y of store.years) y.is_active = false;
    }
    const created: DdaYear = {
      id: randomUUID(),
      year: input.year,
      label: cleanLabel,
      is_active: input.is_active,
      created_at: new Date().toISOString(),
    };
    store.years.push(created);

    let copiedCount = 0;
    if (input.copyFromYearId) {
      const sourceTables = store.tables.filter(
        (t) => t.year_id === input.copyFromYearId
      );
      for (const src of sourceTables) {
        store.tables.push({
          ...src,
          id: randomUUID(),
          year_id: created.id,
          status_indesign: "Belum Dientri",
          status_simdasi:
            src.status_simdasi === "Tidak Perlu"
              ? "Tidak Perlu"
              : "Belum Dientri",
          hasil_pengecekan: "",
          hasil_desk_fgd: "",
          keterangan: "",
          updated_at: new Date().toISOString(),
        });
        copiedCount += 1;
      }
    }

    return { year: created, copiedCount };
  }

  const sql = getDb();
  const newYearId = randomUUID();

  const txQueries = [];
  if (input.is_active) {
    txQueries.push(sql`
      UPDATE public.dda_years SET is_active = FALSE WHERE is_active = TRUE
    `);
  }
  txQueries.push(sql`
    INSERT INTO public.dda_years (id, year, label, is_active)
    VALUES (${newYearId}::uuid, ${input.year}, ${cleanLabel}, ${input.is_active})
    RETURNING *
  `);

  const txResults = (await sql.transaction(txQueries)) as DbRow[][];
  const createdRow = txResults[txResults.length - 1]?.[0];
  if (!createdRow) {
    throw new Error("Gagal menambah tahun DDA baru.");
  }
  const created = mapYear(createdRow);

  let copiedCount = 0;
  if (input.copyFromYearId) {
    const copiedRows = (await sql`
      INSERT INTO public.dda_tables (
        year_id, opd_id, no_tabel, bab, judul, is_wajib, sifat,
        status_indesign, status_simdasi, pj_cek_data,
        hasil_pengecekan, hasil_desk_fgd, keterangan
      )
      SELECT
        ${created.id}::uuid,
        opd_id,
        no_tabel,
        bab,
        judul,
        is_wajib,
        sifat,
        'Belum Dientri',
        CASE WHEN status_simdasi = 'Tidak Perlu' THEN 'Tidak Perlu' ELSE 'Belum Dientri' END,
        pj_cek_data,
        '',
        '',
        ''
      FROM public.dda_tables
      WHERE year_id = ${input.copyFromYearId}::uuid
      RETURNING id
    `) as DbRow[];
    copiedCount = copiedRows.length;
  }

  return { year: created, copiedCount };
}

export async function setActiveDdaYear(id: string): Promise<DdaYear> {
  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    const target = store.years.find((y) => y.id === id);
    if (!target) throw new Error("Tahun DDA tidak ditemukan.");
    for (const y of store.years) y.is_active = y.id === id;
    return target;
  }

  const sql = getDb();
  const results = (await sql.transaction([
    sql`UPDATE public.dda_years SET is_active = FALSE WHERE is_active = TRUE`,
    sql`UPDATE public.dda_years SET is_active = TRUE WHERE id = ${id}::uuid RETURNING *`,
  ])) as DbRow[][];

  const row = results[1]?.[0];
  if (!row) throw new Error("Tahun DDA tidak ditemukan.");
  return mapYear(row);
}

export async function createOpdAgency(input: {
  name: string;
  pic_name?: string;
  pic_whatsapp?: string;
  access_code?: string;
}): Promise<OpdAgency> {
  const cleanName = input.name.trim();
  if (!cleanName) throw new Error("Nama dinas/OPD wajib diisi.");

  const baseSlug = slugify(cleanName) || `opd-${Date.now()}`;
  const requestedCode = input.access_code?.trim().toUpperCase() || "";

  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    if (
      store.agencies.some(
        (a) => a.name.toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      throw new Error("Nama dinas/OPD sudah terdaftar.");
    }
    let uniqueSlug = baseSlug;
    let idx = 1;
    while (store.agencies.some((a) => a.slug === uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${idx++}`;
    }
    let code = requestedCode || generateAccessCode(cleanName);
    while (store.agencies.some((a) => a.access_code === code)) {
      code = generateAccessCode(cleanName);
    }
    const created: OpdAgency = {
      id: randomUUID(),
      name: cleanName,
      slug: uniqueSlug,
      access_code: code,
      pic_name: input.pic_name?.trim() ?? "",
      pic_whatsapp: input.pic_whatsapp?.trim() ?? "",
      is_active: true,
      created_at: new Date().toISOString(),
    };
    store.agencies.push(created);
    return created;
  }

  const sql = getDb();
  const existingRows = (await sql`
    SELECT slug, access_code FROM public.opd_agencies
  `) as DbRow[];
  const slugSet = new Set(existingRows.map((x) => String(x.slug)));
  const codeSet = new Set(existingRows.map((x) => String(x.access_code)));

  let uniqueSlug = baseSlug;
  let idx = 1;
  while (slugSet.has(uniqueSlug)) {
    uniqueSlug = `${baseSlug}-${idx++}`;
  }
  let code = requestedCode || generateAccessCode(cleanName);
  if (!requestedCode) {
    while (codeSet.has(code)) {
      code = generateAccessCode(cleanName);
    }
  }

  const rows = (await sql`
    INSERT INTO public.opd_agencies (name, slug, access_code, pic_name, pic_whatsapp, is_active)
    VALUES (
      ${cleanName},
      ${uniqueSlug},
      ${code},
      ${input.pic_name?.trim() ?? ""},
      ${input.pic_whatsapp?.trim() ?? ""},
      TRUE
    )
    RETURNING *
  `) as DbRow[];

  if (rows.length === 0) throw new Error("Gagal menambah dinas/OPD.");
  return mapAgency(rows[0]);
}

export async function updateOpdAgency(
  id: string,
  patch: Partial<{
    name: string;
    pic_name: string;
    pic_whatsapp: string;
    is_active: boolean;
    access_code: string;
  }>,
  regenerateCode = false
): Promise<OpdAgency> {
  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    const ag = store.agencies.find((a) => a.id === id);
    if (!ag) throw new Error("Dinas/OPD tidak ditemukan.");
    Object.assign(ag, patch);
    if (regenerateCode) {
      let nextCode = generateAccessCode(ag.name);
      while (store.agencies.some((a) => a.access_code === nextCode)) {
        nextCode = generateAccessCode(ag.name);
      }
      ag.access_code = nextCode;
    }
    return ag;
  }

  const sql = getDb();
  const nextPatch: Record<string, unknown> = { ...patch };

  if (regenerateCode) {
    const [curRows, allCodesRows] = await Promise.all([
      sql`SELECT name FROM public.opd_agencies WHERE id = ${id}::uuid LIMIT 1` as Promise<
        DbRow[]
      >,
      sql`SELECT access_code FROM public.opd_agencies` as Promise<DbRow[]>,
    ]);
    const codeSet = new Set(allCodesRows.map((x) => String(x.access_code)));
    const baseName = String(curRows[0]?.name ?? "OPD");
    let nextCode = generateAccessCode(baseName);
    while (codeSet.has(nextCode)) {
      nextCode = generateAccessCode(baseName);
    }
    nextPatch.access_code = nextCode;
  }

  const allowedKeys = [
    "name",
    "pic_name",
    "pic_whatsapp",
    "is_active",
    "access_code",
  ] as const;
  const setClauses: string[] = [];
  const params: unknown[] = [];

  for (const key of allowedKeys) {
    if (nextPatch[key] !== undefined) {
      params.push(nextPatch[key]);
      setClauses.push(`${key} = $${params.length}`);
    }
  }

  if (setClauses.length === 0) {
    const rows = (await sql`
      SELECT * FROM public.opd_agencies WHERE id = ${id}::uuid LIMIT 1
    `) as DbRow[];
    if (rows.length === 0) throw new Error("Dinas/OPD tidak ditemukan.");
    return mapAgency(rows[0]);
  }

  params.push(id);
  const queryText = `UPDATE public.opd_agencies SET ${setClauses.join(", ")} WHERE id = $${params.length}::uuid RETURNING *`;
  const rows = (await sql.query(queryText, params)) as DbRow[];

  if (rows.length === 0) throw new Error("Dinas/OPD tidak ditemukan.");
  return mapAgency(rows[0]);
}

export async function getTableMetaById(tableId: string): Promise<{
  table: DdaTable;
  agency: OpdAgency;
  year: DdaYear;
} | null> {
  if (!isNeonBackendEnabled()) {
    const store = getDemoStore();
    const table = store.tables.find((t) => t.id === tableId);
    if (!table) return null;
    const agency = store.agencies.find((a) => a.id === table.opd_id);
    const year = store.years.find((y) => y.id === table.year_id);
    if (!agency || !year) return null;
    return { table, agency, year };
  }

  const sql = getDb();
  const tableRows = (await sql`
    SELECT * FROM public.dda_tables WHERE id = ${tableId}::uuid LIMIT 1
  `) as DbRow[];
  if (tableRows.length === 0) return null;
  const table = mapTable(tableRows[0]);

  const [agencyRows, yearRows] = await Promise.all([
    sql`SELECT * FROM public.opd_agencies WHERE id = ${table.opd_id}::uuid LIMIT 1` as Promise<
      DbRow[]
    >,
    sql`SELECT * FROM public.dda_years WHERE id = ${table.year_id}::uuid LIMIT 1` as Promise<
      DbRow[]
    >,
  ]);

  if (agencyRows.length === 0 || yearRows.length === 0) return null;
  return {
    table,
    agency: mapAgency(agencyRows[0]),
    year: mapYear(yearRows[0]),
  };
}
