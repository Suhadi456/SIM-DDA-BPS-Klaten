import { randomUUID } from "crypto";
import { generateAccessCode, slugify } from "@/lib/constants";
import { getDemoStore } from "@/lib/demo-store";
import {
  STORAGE_BUCKET,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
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

function useSupabaseBackend(): boolean {
  return isSupabaseConfigured();
}

async function getAdminDbClient() {
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient();
    if (admin) return admin;
  }
  const ssr = await createSupabaseServerClient();
  if (!ssr) {
    throw new Error("Klien Supabase belum terkonfigurasi.");
  }
  return ssr;
}

function getServiceRoleClientStrict() {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY belum diatur di environment server (.env.local / Vercel)."
    );
  }
  return admin;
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

  if (!useSupabaseBackend()) {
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

  const supabase = getServiceRoleClientStrict();

  let agencyQuery = supabase
    .from("opd_agencies")
    .select("*")
    .ilike("access_code", code)
    .eq("is_active", true);

  if (slug) {
    agencyQuery = agencyQuery.eq("slug", slug);
  }

  const { data: agency, error: agencyErr } = await agencyQuery.maybeSingle();
  if (agencyErr || !agency) return null;

  const { data: yearsData } = await supabase
    .from("dda_years")
    .select("*")
    .order("year", { ascending: false });

  const years = (yearsData ?? []) as DdaYear[];
  const selectedYear =
    (yearId ? years.find((y) => y.id === yearId) : null) ??
    years.find((y) => y.is_active) ??
    years[0] ??
    null;

  if (!selectedYear) {
    return { agency: agency as OpdAgency, years, selectedYear: null, tables: [] };
  }

  const { data: tablesData } = await supabase
    .from("dda_tables")
    .select("*")
    .eq("opd_id", agency.id)
    .eq("year_id", selectedYear.id);

  const rawTables = ((tablesData ?? []) as DdaTable[]).sort(sortByNoTabel);
  const tableIds = rawTables.map((t) => t.id);

  const subMap = new Map<string, TableSubmission>();
  if (tableIds.length > 0) {
    const { data: subsData } = await supabase
      .from("table_submissions")
      .select("id, dda_table_id, file_name, sheet_name, pic_name, pic_whatsapp, uploaded_at")
      .in("dda_table_id", tableIds)
      .eq("is_active_version", true);

    for (const s of (subsData ?? []) as TableSubmission[]) {
      subMap.set(s.dda_table_id, s);
    }
  }

  const tables: DdaTable[] = rawTables.map((t) => {
    const sub = subMap.get(t.id) ?? null;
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

  return { agency: agency as OpdAgency, years, selectedYear, tables };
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

  if (!useSupabaseBackend()) {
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

  const supabase = getServiceRoleClientStrict();
  const { data: targetTable } = await supabase
    .from("dda_tables")
    .select("*")
    .eq("id", ddaTableId)
    .eq("opd_id", verified.agency.id)
    .maybeSingle();

  if (!targetTable) return null;

  const targetYearObj = verified.years.find((y) => y.id === targetTable.year_id);
  if (!targetYearObj) return null;

  const prevYears = verified.years
    .filter((y) => y.year < targetYearObj.year)
    .sort((a, b) => b.year - a.year);

  for (const py of prevYears) {
    const { data: prevTable } = await supabase
      .from("dda_tables")
      .select("id")
      .eq("year_id", py.id)
      .eq("no_tabel", targetTable.no_tabel)
      .maybeSingle();

    if (!prevTable) continue;

    const { data: sub } = await supabase
      .from("table_submissions")
      .select("*")
      .eq("dda_table_id", prevTable.id)
      .eq("is_active_version", true)
      .order("uploaded_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (sub) {
      return {
        baseYear: py.year,
        targetYear: targetYearObj.year,
        noTabel: targetTable.no_tabel,
        baseSubmission: sub as TableSubmission,
      };
    }
  }
  return null;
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
  const storagePath = `${input.year_number}/${input.opd_slug}/${timestamp}_${safeFileName}`;

  if (!useSupabaseBackend()) {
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
        contentType:
          input.fileContentType ||
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      };
    }

    // Update PIC dinas jika diisi
    const ag = store.agencies.find((a) => a.id === input.opd_id);
    if (ag) {
      if (input.pic_name) ag.pic_name = input.pic_name;
      if (input.pic_whatsapp) ag.pic_whatsapp = input.pic_whatsapp;
    }

    return { submission: created };
  }

  const supabase = getServiceRoleClientStrict();

  // 1. Unggah file fisik ke Supabase Storage bucket dda-uploads (jika ada fileBuffer)
  let savedStoragePath = storagePath;
  let storageWarning: string | undefined;
  if (input.fileBuffer && input.fileBuffer.byteLength > 0) {
    const { error: uploadErr } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, input.fileBuffer, {
        contentType:
          input.fileContentType ||
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        upsert: true,
      });

    if (uploadErr) {
      savedStoragePath = "";
      storageWarning = `Data angka berhasil tersimpan ke database, namun arsip file fisik ke Storage (${STORAGE_BUCKET}) gagal: ${uploadErr.message}`;
    }
  }

  // 2. Nonaktifkan versi unggahan sebelumnya untuk tabel ini
  await supabase
    .from("table_submissions")
    .update({ is_active_version: false })
    .eq("dda_table_id", input.dda_table_id)
    .eq("is_active_version", true);

  // 3. Simpan versi aktif terbaru
  const { data: inserted, error: insertErr } = await supabase
    .from("table_submissions")
    .insert({
      dda_table_id: input.dda_table_id,
      year_id: input.year_id,
      opd_id: input.opd_id,
      pic_name: input.pic_name,
      pic_whatsapp: input.pic_whatsapp,
      file_name: input.file_name,
      sheet_name: input.sheet_name,
      storage_path: savedStoragePath,
      row_key_column: input.row_key_column,
      parsed_headers: input.parsed_headers,
      parsed_rows: input.parsed_rows,
      is_active_version: true,
    })
    .select("*")
    .single();

  if (insertErr || !inserted) {
    throw new Error(insertErr?.message || "Gagal menyimpan data unggahan ke database.");
  }

  // Perbarui PIC dinas jika diisi
  if (input.pic_name || input.pic_whatsapp) {
    const patch: Record<string, string> = {};
    if (input.pic_name) patch.pic_name = input.pic_name;
    if (input.pic_whatsapp) patch.pic_whatsapp = input.pic_whatsapp;
    await supabase.from("opd_agencies").update(patch).eq("id", input.opd_id);
  }

  return { submission: inserted as TableSubmission, storageWarning };
}

export async function listSubmissionsForTable(
  ddaTableId: string
): Promise<TableSubmission[]> {
  if (!useSupabaseBackend()) {
    const store = getDemoStore();
    return store.submissions
      .filter((s) => s.dda_table_id === ddaTableId)
      .sort(
        (a, b) =>
          new Date(b.uploaded_at).getTime() - new Date(a.uploaded_at).getTime()
      );
  }

  const supabase = await getAdminDbClient();
  const { data, error } = await supabase
    .from("table_submissions")
    .select("*")
    .eq("dda_table_id", ddaTableId)
    .order("uploaded_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as TableSubmission[];
}

export async function getSubmissionDownloadInfo(submissionId: string): Promise<{
  submission: TableSubmission;
  signedUrl?: string;
  buffer?: Uint8Array;
  contentType?: string;
} | null> {
  if (!useSupabaseBackend()) {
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

  const supabase = await getAdminDbClient();
  const { data: sub } = await supabase
    .from("table_submissions")
    .select("*")
    .eq("id", submissionId)
    .maybeSingle();

  if (!sub) return null;
  const submission = sub as TableSubmission;

  if (
    submission.storage_path &&
    !submission.storage_path.startsWith("seed/") &&
    !submission.storage_path.startsWith("pending-storage/")
  ) {
    const { data: signed } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(submission.storage_path, 60, {
        download: submission.file_name,
      });
    if (signed?.signedUrl) {
      return { submission, signedUrl: signed.signedUrl };
    }
  }

  return { submission };
}

// =============================================================================
// 2. ADMIN IPDS — MONITORING, FGD, IMPORT MASTER, KOMPARASI, KELOLA TAHUN/OPD
// =============================================================================

export async function getAdminOverview(requestedYearId?: string) {
  if (!useSupabaseBackend()) {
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

  const supabase = await getAdminDbClient();

  const [{ data: yearsData }, { data: agenciesData }] = await Promise.all([
    supabase.from("dda_years").select("*").order("year", { ascending: false }),
    supabase.from("opd_agencies").select("*").order("name", { ascending: true }),
  ]);

  const years = (yearsData ?? []) as DdaYear[];
  const agencies = (agenciesData ?? []) as OpdAgency[];
  const agencyMap = new Map(agencies.map((a) => [a.id, a]));

  const selectedYear =
    (requestedYearId ? years.find((y) => y.id === requestedYearId) : null) ??
    years.find((y) => y.is_active) ??
    years[0] ??
    null;

  if (!selectedYear) {
    return {
      mode: "supabase" as const,
      years,
      selectedYear: null,
      agencies,
      tables: [] as DdaTable[],
      stats: computeStats([]),
    };
  }

  const [{ data: tablesData }, { data: subsData }] = await Promise.all([
    supabase.from("dda_tables").select("*").eq("year_id", selectedYear.id),
    supabase
      .from("table_submissions")
      .select("id, dda_table_id, file_name, sheet_name, pic_name, pic_whatsapp, uploaded_at")
      .eq("year_id", selectedYear.id)
      .eq("is_active_version", true),
  ]);

  const subMap = new Map<string, TableSubmission>();
  for (const s of (subsData ?? []) as TableSubmission[]) {
    subMap.set(s.dda_table_id, s);
  }

  const tables: DdaTable[] = ((tablesData ?? []) as DdaTable[])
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
    mode: "supabase" as const,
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

  if (!useSupabaseBackend()) {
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
      bab: Math.min(13, Math.max(1, input.bab)),
      judul,
      is_wajib: Boolean(input.is_wajib),
      sifat: input.sifat ?? "Desentralisasi",
      status_indesign: "Belum Dientri",
      status_simdasi: "Belum Dientri",
      pj_cek_data: input.pj_cek_data?.trim() ?? "",
      hasil_pengecekan: "",
      hasil_desk_fgd: "",
      keterangan: input.keterangan?.trim() ?? "",
      updated_at: new Date().toISOString(),
    };
    store.tables.push(created);
    return created;
  }

  const supabase = await getAdminDbClient();
  const { data, error } = await supabase
    .from("dda_tables")
    .insert({
      year_id: input.year_id,
      opd_id: input.opd_id,
      no_tabel: noTabel,
      bab: Math.min(13, Math.max(1, input.bab)),
      judul,
      is_wajib: Boolean(input.is_wajib),
      sifat: input.sifat ?? "Desentralisasi",
      status_indesign: "Belum Dientri",
      status_simdasi: "Belum Dientri",
      pj_cek_data: input.pj_cek_data?.trim() ?? "",
      hasil_pengecekan: "",
      hasil_desk_fgd: "",
      keterangan: input.keterangan?.trim() ?? "",
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Gagal menambahkan tabel DDA baru.");
  }
  return data as DdaTable;
}

export async function deleteDdaTable(id: string): Promise<void> {
  if (!useSupabaseBackend()) {
    const store = getDemoStore();
    const idx = store.tables.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error("Tabel DDA tidak ditemukan.");
    store.tables.splice(idx, 1);
    store.submissions = store.submissions.filter((s) => s.dda_table_id !== id);
    return;
  }

  const supabase = await getAdminDbClient();
  const { error } = await supabase.from("dda_tables").delete().eq("id", id);
  if (error) {
    throw new Error(error.message || "Gagal menghapus tabel DDA.");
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
  if (!useSupabaseBackend()) {
    const store = getDemoStore();
    const target = store.tables.find((t) => t.id === id);
    if (!target) throw new Error("Tabel DDA tidak ditemukan.");
    Object.assign(target, patch, { updated_at: new Date().toISOString() });
    return target;
  }

  const supabase = await getAdminDbClient();
  const { data, error } = await supabase
    .from("dda_tables")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Gagal memperbarui data tabel.");
  }
  return data as DdaTable;
}

export async function importMasterTables(
  yearId: string,
  rows: MasterImportRow[]
): Promise<{ imported: number; createdAgencies: number }> {
  if (rows.length === 0) return { imported: 0, createdAgencies: 0 };

  if (!useSupabaseBackend()) {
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
        const baseSlug = slugify(r.sumber_opd) || `opd-${store.agencies.length + 1}`;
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

  const supabase = await getAdminDbClient();
  const { data: yearObj } = await supabase
    .from("dda_years")
    .select("year")
    .eq("id", yearId)
    .single();
  const suffixYear = String(yearObj?.year ?? 2026).slice(-2);

  const { data: existingAgencies } = await supabase.from("opd_agencies").select("*");
  const agencyByName = new Map<string, OpdAgency>();
  const usedSlugs = new Set<string>();
  const usedCodes = new Set<string>();

  for (const ag of (existingAgencies ?? []) as OpdAgency[]) {
    agencyByName.set(ag.name.toLowerCase(), ag);
    usedSlugs.add(ag.slug);
    usedCodes.add(ag.access_code);
  }

  let createdAgencies = 0;
  const upsertPayload = [];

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

      const { data: created, error: createErr } = await supabase
        .from("opd_agencies")
        .insert({
          name: r.sumber_opd,
          slug: uniqueSlug,
          access_code: code,
          pic_name: "",
          pic_whatsapp: "",
          is_active: true,
        })
        .select("*")
        .single();

      if (createErr || !created) {
        throw new Error(createErr?.message || `Gagal membuat OPD ${r.sumber_opd}`);
      }
      agency = created as OpdAgency;
      agencyByName.set(agency.name.toLowerCase(), agency);
      createdAgencies += 1;
    }

    upsertPayload.push({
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
    });
  }

  const { error: upsertErr } = await supabase
    .from("dda_tables")
    .upsert(upsertPayload, { onConflict: "year_id,no_tabel" });

  if (upsertErr) {
    throw new Error(upsertErr.message);
  }

  return { imported: upsertPayload.length, createdAgencies };
}

export async function getComparisonContext(
  requestedNoTabel?: string,
  requestedBaseYearId?: string,
  requestedTargetYearId?: string
) {
  if (!useSupabaseBackend()) {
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

    // Katalog unik no_tabel lintas tahun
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
          (s) => s.dda_table_id === selectedEntry.baseTableId && s.is_active_version
        ) ?? null
      : null;
    const targetSubmission = selectedEntry?.targetTableId
      ? store.submissions.find(
          (s) => s.dda_table_id === selectedEntry.targetTableId && s.is_active_version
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

  const supabase = await getAdminDbClient();
  const [{ data: yearsData }, { data: agenciesData }] = await Promise.all([
    supabase.from("dda_years").select("*").order("year", { ascending: true }),
    supabase.from("opd_agencies").select("*"),
  ]);

  const years = (yearsData ?? []) as DdaYear[];
  const agencyMap = new Map(((agenciesData ?? []) as OpdAgency[]).map((a) => [a.id, a]));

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
    new Set([baseYear?.id, targetYear?.id].filter((v): v is string => Boolean(v)))
  );

  const [{ data: tablesData }, { data: activeSubsMeta }] =
    relevantYearIds.length > 0
      ? await Promise.all([
          supabase.from("dda_tables").select("*").in("year_id", relevantYearIds),
          supabase
            .from("table_submissions")
            .select("dda_table_id")
            .in("year_id", relevantYearIds)
            .eq("is_active_version", true),
        ])
      : [{ data: [] }, { data: [] }];

  const subTableIdSet = new Set(
    ((activeSubsMeta ?? []) as Array<{ dda_table_id: string }>).map(
      (s) => s.dda_table_id
    )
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

  for (const t of (tablesData ?? []) as DdaTable[]) {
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

  let baseSubmission: TableSubmission | null = null;
  let targetSubmission: TableSubmission | null = null;

  if (selectedEntry?.baseTableId) {
    const { data } = await supabase
      .from("table_submissions")
      .select("*")
      .eq("dda_table_id", selectedEntry.baseTableId)
      .eq("is_active_version", true)
      .order("uploaded_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    baseSubmission = (data as TableSubmission) ?? null;
  }

  if (selectedEntry?.targetTableId) {
    const { data } = await supabase
      .from("table_submissions")
      .select("*")
      .eq("dda_table_id", selectedEntry.targetTableId)
      .eq("is_active_version", true)
      .order("uploaded_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    targetSubmission = (data as TableSubmission) ?? null;
  }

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
  if (!useSupabaseBackend()) {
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
      label: input.label || `Kabupaten Klaten Dalam Angka ${input.year}`,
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
            src.status_simdasi === "Tidak Perlu" ? "Tidak Perlu" : "Belum Dientri",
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

  const supabase = await getAdminDbClient();

  if (input.is_active) {
    await supabase.from("dda_years").update({ is_active: false }).eq("is_active", true);
  }

  const { data: created, error } = await supabase
    .from("dda_years")
    .insert({
      year: input.year,
      label: input.label || `Kabupaten Klaten Dalam Angka ${input.year}`,
      is_active: input.is_active,
    })
    .select("*")
    .single();

  if (error || !created) {
    throw new Error(error?.message || "Gagal menambah tahun DDA baru.");
  }

  let copiedCount = 0;
  if (input.copyFromYearId) {
    const { data: srcTables } = await supabase
      .from("dda_tables")
      .select("*")
      .eq("year_id", input.copyFromYearId);

    const cloned = ((srcTables ?? []) as DdaTable[]).map((src) => ({
      year_id: created.id,
      opd_id: src.opd_id,
      no_tabel: src.no_tabel,
      bab: src.bab,
      judul: src.judul,
      is_wajib: src.is_wajib,
      sifat: src.sifat,
      status_indesign: "Belum Dientri" as IndesignStatus,
      status_simdasi: (src.status_simdasi === "Tidak Perlu"
        ? "Tidak Perlu"
        : "Belum Dientri") as SimdasiStatus,
      pj_cek_data: src.pj_cek_data,
      hasil_pengecekan: "",
      hasil_desk_fgd: "",
      keterangan: "",
    }));

    if (cloned.length > 0) {
      const { error: cloneErr } = await supabase.from("dda_tables").insert(cloned);
      if (cloneErr) throw new Error(cloneErr.message);
      copiedCount = cloned.length;
    }
  }

  return { year: created as DdaYear, copiedCount };
}

export async function setActiveDdaYear(id: string): Promise<DdaYear> {
  if (!useSupabaseBackend()) {
    const store = getDemoStore();
    const target = store.years.find((y) => y.id === id);
    if (!target) throw new Error("Tahun DDA tidak ditemukan.");
    for (const y of store.years) y.is_active = y.id === id;
    return target;
  }

  const supabase = await getAdminDbClient();
  await supabase.from("dda_years").update({ is_active: false }).eq("is_active", true);
  const { data, error } = await supabase
    .from("dda_years")
    .update({ is_active: true })
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) throw new Error(error?.message || "Gagal mengaktifkan tahun.");
  return data as DdaYear;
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

  if (!useSupabaseBackend()) {
    const store = getDemoStore();
    if (store.agencies.some((a) => a.name.toLowerCase() === cleanName.toLowerCase())) {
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

  const supabase = await getAdminDbClient();
  const { data: existingList } = await supabase
    .from("opd_agencies")
    .select("slug, access_code");
  const slugSet = new Set(
    ((existingList ?? []) as Array<{ slug: string }>).map((x) => x.slug)
  );
  const codeSet = new Set(
    ((existingList ?? []) as Array<{ access_code: string }>).map(
      (x) => x.access_code
    )
  );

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

  const { data, error } = await supabase
    .from("opd_agencies")
    .insert({
      name: cleanName,
      slug: uniqueSlug,
      access_code: code,
      pic_name: input.pic_name?.trim() ?? "",
      pic_whatsapp: input.pic_whatsapp?.trim() ?? "",
      is_active: true,
    })
    .select("*")
    .single();

  if (error || !data) throw new Error(error?.message || "Gagal menambah dinas/OPD.");
  return data as OpdAgency;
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
  if (!useSupabaseBackend()) {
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

  const supabase = await getAdminDbClient();
  const updateBody: Record<string, unknown> = { ...patch };

  if (regenerateCode) {
    const { data: current } = await supabase
      .from("opd_agencies")
      .select("name")
      .eq("id", id)
      .single();
    updateBody.access_code = generateAccessCode(current?.name ?? "OPD");
  }

  const { data, error } = await supabase
    .from("opd_agencies")
    .update(updateBody)
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) throw new Error(error?.message || "Gagal memperbarui data OPD.");
  return data as OpdAgency;
}

export async function getTableMetaById(tableId: string): Promise<{
  table: DdaTable;
  agency: OpdAgency;
  year: DdaYear;
} | null> {
  if (!useSupabaseBackend()) {
    const store = getDemoStore();
    const table = store.tables.find((t) => t.id === tableId);
    if (!table) return null;
    const agency = store.agencies.find((a) => a.id === table.opd_id);
    const year = store.years.find((y) => y.id === table.year_id);
    if (!agency || !year) return null;
    return { table, agency, year };
  }

  const supabase = await getAdminDbClient();
  const { data: table } = await supabase
    .from("dda_tables")
    .select("*")
    .eq("id", tableId)
    .maybeSingle();
  if (!table) return null;

  const [{ data: agency }, { data: year }] = await Promise.all([
    supabase.from("opd_agencies").select("*").eq("id", table.opd_id).maybeSingle(),
    supabase.from("dda_years").select("*").eq("id", table.year_id).maybeSingle(),
  ]);

  if (!agency || !year) return null;
  return {
    table: table as DdaTable,
    agency: agency as OpdAgency,
    year: year as DdaYear,
  };
}
