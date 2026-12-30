import { NextResponse } from "next/server";
import { createDdaTable } from "@/lib/repository";
import { requireAdminSession } from "@/lib/supabase/server";
import type { TableSifat } from "@/types/dda";

export async function POST(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      year_id?: string;
      opd_id?: string;
      no_tabel?: string;
      bab?: number;
      judul?: string;
      is_wajib?: boolean;
      sifat?: TableSifat;
      pj_cek_data?: string;
      keterangan?: string;
    };

    if (!body.year_id || !body.opd_id || !body.no_tabel?.trim() || !body.judul?.trim()) {
      return NextResponse.json(
        { error: "Tahun, Dinas/OPD, Nomor Tabel, dan Judul wajib diisi." },
        { status: 400 }
      );
    }

    const babNum =
      Number(body.bab) ||
      parseInt(body.no_tabel.trim().match(/^(\d+)/)?.[1] ?? "1", 10) ||
      1;

    const table = await createDdaTable({
      year_id: body.year_id,
      opd_id: body.opd_id,
      no_tabel: body.no_tabel,
      bab: babNum,
      judul: body.judul,
      is_wajib: body.is_wajib,
      sifat: body.sifat,
      pj_cek_data: body.pj_cek_data,
      keterangan: body.keterangan,
    });

    return NextResponse.json({ success: true, table });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menambah tabel DDA." },
      { status: 500 }
    );
  }
}
