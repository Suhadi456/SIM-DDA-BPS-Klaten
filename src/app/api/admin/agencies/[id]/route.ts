import { NextResponse } from "next/server";
import { updateOpdAgency } from "@/lib/repository";
import { requireAdminSession } from "@/lib/supabase/server";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      action?: string;
      name?: string;
      pic_name?: string;
      pic_whatsapp?: string;
      is_active?: boolean;
      access_code?: string;
    };

    const regenerate = body.action === "regenerate_code";
    const patch: Partial<{
      name: string;
      pic_name: string;
      pic_whatsapp: string;
      is_active: boolean;
      access_code: string;
    }> = {};

    if (body.name !== undefined) patch.name = body.name.trim();
    if (body.pic_name !== undefined) patch.pic_name = body.pic_name.trim();
    if (body.pic_whatsapp !== undefined) patch.pic_whatsapp = body.pic_whatsapp.trim();
    if (body.is_active !== undefined) patch.is_active = body.is_active;
    if (body.access_code !== undefined && !regenerate) {
      patch.access_code = body.access_code.trim().toUpperCase();
    }

    const agency = await updateOpdAgency(id, patch, regenerate);
    return NextResponse.json({ success: true, agency });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memperbarui Dinas/OPD." },
      { status: 500 }
    );
  }
}
