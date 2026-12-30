import { NextResponse } from "next/server";
import { listSubmissionsForTable } from "@/lib/repository";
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
    const submissions = await listSubmissionsForTable(id);
    return NextResponse.json({ submissions });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat riwayat unggahan." },
      { status: 500 }
    );
  }
}
