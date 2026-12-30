import { NextResponse } from "next/server";
import { getTableMetaById, saveTableSubmission } from "@/lib/repository";
import { requireAdminSession } from "@/lib/supabase/server";
import type { ParsedRow } from "@/types/dda";

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_EXT = /\.(xlsx|xls|csv)$/i;

export async function POST(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const ddaTableId = String(formData.get("ddaTableId") ?? "").trim();
    const sheetName = String(formData.get("sheetName") ?? "").trim();
    const rowKeyColumn = String(formData.get("rowKeyColumn") ?? "").trim();
    const parsedHeadersRaw = String(formData.get("parsedHeaders") ?? "[]");
    const parsedRowsRaw = String(formData.get("parsedRows") ?? "[]");
    const fileEntry = formData.get("file");

    if (!ddaTableId) {
      return NextResponse.json(
        { error: "ID tabel DDA tujuan wajib dipilih." },
        { status: 400 }
      );
    }

    const meta = await getTableMetaById(ddaTableId);
    if (!meta) {
      return NextResponse.json(
        { error: "Master tabel untuk tahun tersebut tidak ditemukan." },
        { status: 404 }
      );
    }

    let parsedHeaders: string[] = [];
    let parsedRows: ParsedRow[] = [];
    try {
      parsedHeaders = JSON.parse(parsedHeadersRaw) as string[];
      parsedRows = JSON.parse(parsedRowsRaw) as ParsedRow[];
    } catch {
      return NextResponse.json(
        { error: "Data Excel ter-parse tidak valid." },
        { status: 400 }
      );
    }

    if (parsedRows.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada baris data yang dapat disimpan." },
        { status: 400 }
      );
    }

    let fileName = String(formData.get("fileName") ?? "manual-admin-upload.xlsx");
    let fileBuffer: Uint8Array | undefined;
    let fileContentType: string | undefined;

    if (fileEntry && typeof fileEntry !== "string") {
      fileName = fileEntry.name || fileName;
      if (!ALLOWED_EXT.test(fileName)) {
        return NextResponse.json(
          { error: "Format berkas harus berupa .xlsx, .xls, atau .csv." },
          { status: 400 }
        );
      }
      if (fileEntry.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { error: "Ukuran berkas melebihi batas maksimal 15 MB." },
          { status: 400 }
        );
      }
      fileContentType = fileEntry.type || undefined;
      fileBuffer = new Uint8Array(await fileEntry.arrayBuffer());
    }

    const { submission, storageWarning } = await saveTableSubmission({
      dda_table_id: meta.table.id,
      year_id: meta.year.id,
      opd_id: meta.agency.id,
      opd_slug: meta.agency.slug,
      year_number: meta.year.year,
      pic_name: `Admin IPDS (${auth.email ?? "BPS"})`,
      pic_whatsapp: meta.agency.pic_whatsapp || "",
      file_name: fileName,
      sheet_name: sheetName,
      row_key_column: rowKeyColumn,
      parsed_headers: parsedHeaders,
      parsed_rows: parsedRows,
      fileBuffer,
      fileContentType,
    });

    return NextResponse.json({
      success: true,
      submission,
      storageWarning: storageWarning ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengunggah Excel pembanding." },
      { status: 500 }
    );
  }
}
