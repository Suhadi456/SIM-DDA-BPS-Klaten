import { NextResponse } from "next/server";
import { isEnvAdminConfigured } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/db";
import { isAuthSecretConfigured } from "@/lib/session";

export async function GET() {
  const dbReady = isDatabaseConfigured();
  if (!dbReady) {
    return NextResponse.json({
      mode: "demo" as const,
      dbReady: false,
      authReady: false,
      missingEnv: ["DATABASE_URL"],
    });
  }

  const missingEnv: string[] = [];
  if (!isAuthSecretConfigured()) missingEnv.push("AUTH_SECRET");
  if (!isEnvAdminConfigured()) {
    // Catatan: bisa juga menggunakan tabel admin_users di Neon
    missingEnv.push("ADMIN_EMAIL / ADMIN_PASSWORD (atau tabel admin_users)");
  }

  return NextResponse.json({
    mode: "neon" as const,
    dbReady: true,
    authReady: isAuthSecretConfigured(),
    missingEnv,
  });
}
