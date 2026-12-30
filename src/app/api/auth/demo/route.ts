import { NextResponse } from "next/server";
import { DEMO_ADMIN_COOKIE, isSupabaseConfigured } from "@/lib/supabase/config";

export async function POST(request: Request) {
  if (isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Mode Demo Lokal dinonaktifkan karena koneksi Supabase sudah aktif. Gunakan login Supabase Auth.",
      },
      { status: 403 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as { action?: string };
  const res = NextResponse.json({ ok: true });

  if (body.action === "logout") {
    res.cookies.delete(DEMO_ADMIN_COOKIE);
    return res;
  }

  res.cookies.set(DEMO_ADMIN_COOKIE, "active", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  return res;
}
