import { NextResponse } from "next/server";
import { deleteDdaTable, updateDdaTable } from "@/lib/repository";
import { requireAdminSession } from "@/lib/supabase/server";
import type { IndesignStatus, SimdasiStatus, TableSifat } from "@/types/dda";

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
    const body = (await request.json()) as Partial<{
      status_indesign: IndesignStatus;
      status_simdasi: SimdasiStatus;
      pj_cek_data: string;
      hasil_pengecekan: string;
      hasil_desk_fgd: string;
      keterangan: string;
      is_wajib: boolean;
      sifat: TableSifat;
    }>;

    const updated = await updateDdaTable(id, body);
    return NextResponse.json({ table: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memperbarui status tabel." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    await deleteDdaTable(id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus tabel DDA." },
      { status: 500 }
    );
  }
}
