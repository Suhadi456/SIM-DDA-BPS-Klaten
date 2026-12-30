import { NextResponse } from "next/server";
import { getComparisonContext } from "@/lib/repository";
import { requireAdminSession } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const noTabel = searchParams.get("noTabel") ?? undefined;
    const baseYearId = searchParams.get("baseYearId") ?? undefined;
    const targetYearId = searchParams.get("targetYearId") ?? undefined;

    const data = await getComparisonContext(noTabel, baseYearId, targetYearId);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat data perbandingan YoY." },
      { status: 500 }
    );
  }
}
