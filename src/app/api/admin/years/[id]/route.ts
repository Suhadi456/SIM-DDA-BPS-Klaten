import { NextResponse } from "next/server";
import { setActiveDdaYear } from "@/lib/repository";
import { requireAdminSession } from "@/lib/supabase/server";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const updated = await setActiveDdaYear(id);
    return NextResponse.json({ success: true, year: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengaktifkan tahun DDA." },
      { status: 500 }
    );
  }
}
