import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { verifyOpdAccess } from "@/lib/repository";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`portal_verify:${ip}`, 25, 5 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan kode akses. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = (await request.json()) as {
      code?: string;
      slug?: string;
      yearId?: string;
    };

    const code = body.code?.trim() ?? "";
    if (!code) {
      return NextResponse.json(
        { error: "Kode akses dinas wajib diisi." },
        { status: 400 }
      );
    }

    const result = await verifyOpdAccess(code, body.slug, body.yearId);
    if (!result) {
      return NextResponse.json(
        { error: "Kode akses tidak valid atau dinas sedang nonaktif." },
        { status: 401 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memverifikasi kode akses.",
      },
      { status: 500 }
    );
  }
}
