import { NextResponse } from "next/server";
import { importMasterTables } from "@/lib/repository";
import { requireAdminSession } from "@/lib/supabase/server";
import type { MasterImportRow } from "@/types/dda";

export async function POST(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      yearId?: string;
      rows?: MasterImportRow[];
    };

    if (!body.yearId || !Array.isArray(body.rows) || body.rows.length === 0) {
      return NextResponse.json(
        { error: "Tahun DDA dan daftar baris master wajib diisi." },
        { status: 400 }
      );
    }

    const result = await importMasterTables(body.yearId, body.rows);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengimpor master Excel." },
      { status: 500 }
    );
  }
}
