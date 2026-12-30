import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import {
  DEMO_ADMIN_COOKIE,
  getSupabaseServerConfig,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "./config";

/**
 * Supabase SSR client menggunakan cookie sesi Admin IPDS (anon key + JWT user).
 */
export async function createSupabaseServerClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseServerConfig();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: Array<{
          name: string;
          value: string;
          options: CookieOptions;
        }>
      ) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Read-only cookie store in Server Components; middleware refreshes session
        }
      },
    },
  });
}

/**
 * Supabase Admin Client HANYA UNTUK SISI SERVER (API Routes / Server Actions).
 * Memakai SUPABASE_SERVICE_ROLE_KEY agar Portal Dinas (Pola B) dapat memvalidasi
 * access_code dan menyimpan unggahan tanpa membuka akses publik pada RLS.
 */
export function createSupabaseAdminClient() {
  if (!isSupabaseAdminConfigured()) {
    return null;
  }
  const { url, serviceRoleKey } = getSupabaseServerConfig();
  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Guard otorisasi Admin IPDS untuk seluruh endpoint /api/admin/*
 */
export async function requireAdminSession(): Promise<{
  ok: boolean;
  email: string | null;
  mode: "supabase" | "demo";
}> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return { ok: false, email: null, mode: "supabase" };
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) {
      return { ok: false, email: null, mode: "supabase" };
    }
    return { ok: true, email: user.email ?? "admin@bpsklaten.go.id", mode: "supabase" };
  }

  // Fallback Mode Demo Lokal hanya aktif bila env Supabase belum dikonfigurasi
  const cookieStore = await cookies();
  const hasDemo = cookieStore.get(DEMO_ADMIN_COOKIE)?.value === "active";
  if (!hasDemo) {
    return { ok: false, email: null, mode: "demo" };
  }
  return { ok: true, email: "admin.ipds@bpsklaten.demo", mode: "demo" };
}
