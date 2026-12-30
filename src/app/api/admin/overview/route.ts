import { NextResponse } from "next/server";
import { getAdminOverview } from "@/lib/repository";
import { requireAdminSession } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: "Akses ditolak. Silakan login Admin IPDS." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const yearId = searchParams.get("yearId") ?? undefined;
    const overview = await getAdminOverview(yearId);
    return NextResponse.json({
      ...overview,
      adminEmail: auth.email,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat data monitoring." },
      { status: 500 }
    );
  }
}
