import { NextResponse } from "next/server";
import { createDdaYear } from "@/lib/repository";
import { requireAdminSession } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      year?: number;
      label?: string;
      is_active?: boolean;
      copyFromYearId?: string | null;
    };

    const yearNum = Number(body.year);
    if (!Number.isInteger(yearNum) || yearNum < 2000 || yearNum > 2100) {
      return NextResponse.json(
        { error: "Tahun DDA harus berupa angka 4 digit yang valid." },
        { status: 400 }
      );
    }

    const result = await createDdaYear({
      year: yearNum,
      label: body.label?.trim() || `Kabupaten Klaten Dalam Angka ${yearNum}`,
      is_active: Boolean(body.is_active),
      copyFromYearId: body.copyFromYearId ?? null,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal membuat tahun DDA baru." },
      { status: 500 }
    );
  }
}
