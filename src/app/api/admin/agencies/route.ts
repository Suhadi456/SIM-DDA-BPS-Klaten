import { NextResponse } from "next/server";
import { createOpdAgency } from "@/lib/repository";
import { requireAdminSession } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      name?: string;
      pic_name?: string;
      pic_whatsapp?: string;
      access_code?: string;
    };

    if (!body.name?.trim()) {
      return NextResponse.json(
        { error: "Nama Dinas/OPD wajib diisi." },
        { status: 400 }
      );
    }

    const agency = await createOpdAgency({
      name: body.name,
      pic_name: body.pic_name,
      pic_whatsapp: body.pic_whatsapp,
      access_code: body.access_code,
    });

    return NextResponse.json({ success: true, agency });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menambah Dinas/OPD." },
      { status: 500 }
    );
  }
}
