export const DEMO_ADMIN_COOKIE = "sim_dda_demo_admin";
export const STORAGE_BUCKET =
  process.env.SUPABASE_STORAGE_BUCKET?.trim() || "dda-uploads";

function normalizeSupabaseUrl(raw?: string): string {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed || trimmed.includes("your-project")) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    return parsed.origin;
  } catch {
    return "";
  }
}

function getRawAnonKey(): string {
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    "";
  if (!key || key.includes("your-anon")) return "";
  return key;
}

function getRawServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!key || key.includes("your-service-role")) return "";
  return key;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) && getRawAnonKey()
  );
}

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(
    normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      getRawServiceRoleKey()
  );
}

export function getSupabasePublicConfig() {
  return {
    url: normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    anonKey: getRawAnonKey(),
  };
}

export function getSupabaseServerConfig() {
  return {
    url: normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    anonKey: getRawAnonKey(),
    serviceRoleKey: getRawServiceRoleKey(),
  };
}
