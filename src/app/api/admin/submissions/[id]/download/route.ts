import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getSubmissionDownloadInfo } from "@/lib/repository";
import { requireAdminSession } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const info = await getSubmissionDownloadInfo(id);
    if (!info) {
      return NextResponse.json(
        { error: "Berkas unggahan tidak ditemukan." },
        { status: 404 }
      );
    }

    // 1. Jika ada Signed URL asli dari Supabase Storage privat, langsung redirect unduh
    if (info.signedUrl) {
      return NextResponse.redirect(info.signedUrl);
    }

    const safeFileName = (info.submission.file_name || "data_dda.xlsx").replace(
      /[^a-zA-Z0-9._ -]/g,
      "_"
    );

    // 2. Jika ada buffer file fisik yang tersimpan di sesi lokal (Mode Demo), kirim langsung
    if (info.buffer && info.buffer.byteLength > 0) {
      const arrayBuffer = new Uint8Array(info.buffer).buffer;
      return new NextResponse(arrayBuffer, {
        status: 200,
        headers: {
          "Content-Type":
            info.contentType ||
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${safeFileName}"`,
        },
      });
    }

    // 3. Fallback untuk data seed (tanpa file fisik di bucket): rakit ulang .xlsx dari parsed_rows
    const wb = XLSX.utils.book_new();
    const keyCol = info.submission.row_key_column || "Baris";
    const rows = (info.submission.parsed_rows ?? []).map((r) => ({
      [keyCol]: r.raw_key,
      ...(r.values ?? {}),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(
      wb,
      ws,
      (info.submission.sheet_name || "Data").slice(0, 31)
    );
    const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const finalName = safeFileName.toLowerCase().endsWith(".xlsx")
      ? safeFileName
      : `${safeFileName}.xlsx`;

    return new NextResponse(out, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${finalName}"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengunduh berkas Excel." },
      { status: 500 }
    );
  }
}
