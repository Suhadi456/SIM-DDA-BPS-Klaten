import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  DEMO_ADMIN_COOKIE,
  getSupabasePublicConfig,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isAdminLogin = pathname === "/admin/login";
  const isProtectedAdmin = pathname === "/admin" || pathname.startsWith("/admin/");

  if (!isProtectedAdmin) {
    return NextResponse.next();
  }

  // =========================================================================
  // MODE 1: SUPABASE LIVE (KEAMANAN KETAT — COOKIE DEMO DIABAIKAN TOTAL)
  // =========================================================================
  if (isSupabaseConfigured()) {
    let response = NextResponse.next({ request });
    const { url, anonKey } = getSupabasePublicConfig();

    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options: CookieOptions;
          }>
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user && !isAdminLogin) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/admin/login";
      loginUrl.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(loginUrl);
    }

    if (user && isAdminLogin) {
      const adminUrl = request.nextUrl.clone();
      adminUrl.pathname = "/admin";
      adminUrl.search = "";
      return NextResponse.redirect(adminUrl);
    }

    return response;
  }

  // =========================================================================
  // MODE 2: DEMO LOKAL (HANYA AKTIF BILA ENV SUPABASE BELUM DIKONFIGURASI)
  // =========================================================================
  const hasDemoSession =
    request.cookies.get(DEMO_ADMIN_COOKIE)?.value === "active";

  if (!hasDemoSession && !isAdminLogin) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/admin/login";
    loginUrl.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (hasDemoSession && isAdminLogin) {
    const adminUrl = request.nextUrl.clone();
    adminUrl.pathname = "/admin";
    adminUrl.search = "";
    return NextResponse.redirect(adminUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
