import { NextResponse } from "next/server";
import { saveTableSubmission, verifyOpdAccess } from "@/lib/repository";
import type { ParsedRow } from "@/types/dda";

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_EXT = /\.(xlsx|xls|csv)$/i;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const code = String(formData.get("code") ?? "").trim();
    const slug = String(formData.get("slug") ?? "").trim() || undefined;
    const ddaTableId = String(formData.get("ddaTableId") ?? "").trim();
    const yearId = String(formData.get("yearId") ?? "").trim();
    const picName = String(formData.get("picName") ?? "").trim();
    const picWhatsapp = String(formData.get("picWhatsapp") ?? "").trim();
    const sheetName = String(formData.get("sheetName") ?? "").trim();
    const rowKeyColumn = String(formData.get("rowKeyColumn") ?? "").trim();
    const parsedHeadersRaw = String(formData.get("parsedHeaders") ?? "[]");
    const parsedRowsRaw = String(formData.get("parsedRows") ?? "[]");
    const fileEntry = formData.get("file");

    if (!code || !ddaTableId || !yearId) {
      return NextResponse.json(
        { error: "Kode akses, tahun, dan ID tabel wajib disertakan." },
        { status: 400 }
      );
    }

    if (!picName || !picWhatsapp) {
      return NextResponse.json(
        { error: "Nama PIC dan nomor WhatsApp wajib diisi." },
        { status: 400 }
      );
    }

    // Validasi ketat di server menggunakan Service Role Key
    const verified = await verifyOpdAccess(code, slug, yearId);
    if (!verified) {
      return NextResponse.json(
        { error: "Kode akses dinas tidak valid." },
        { status: 401 }
      );
    }

    // Pastikan tabel tersebut memang milik dinas yang terverifikasi (anti-IDOR)
    const ownedTable = verified.tables.find((t) => t.id === ddaTableId);
    if (!ownedTable) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses untuk mengunggah pada tabel ini." },
        { status: 403 }
      );
    }

    let parsedHeaders: string[] = [];
    let parsedRows: ParsedRow[] = [];
    try {
      parsedHeaders = JSON.parse(parsedHeadersRaw) as string[];
      parsedRows = JSON.parse(parsedRowsRaw) as ParsedRow[];
    } catch {
      return NextResponse.json(
        { error: "Format data tabel ter-parse tidak valid." },
        { status: 400 }
      );
    }

    if (!Array.isArray(parsedRows) || parsedRows.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada baris data yang terbaca dari file Excel." },
        { status: 400 }
      );
    }

    let fileName = String(formData.get("fileName") ?? "upload.xlsx");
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
      const arrBuf = await fileEntry.arrayBuffer();
      fileBuffer = new Uint8Array(arrBuf);
    }

    const yearNumber = verified.selectedYear?.year ?? new Date().getFullYear();

    const { submission, storageWarning } = await saveTableSubmission({
      dda_table_id: ownedTable.id,
      year_id: ownedTable.year_id,
      opd_id: verified.agency.id,
      opd_slug: verified.agency.slug,
      year_number: yearNumber,
      pic_name: picName,
      pic_whatsapp: picWhatsapp,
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
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memproses unggahan berkas Excel.",
      },
      { status: 500 }
    );
  }
}
