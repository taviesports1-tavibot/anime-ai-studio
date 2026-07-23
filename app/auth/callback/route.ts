import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const appOrigin = configuredAppOrigin() ?? url.origin;
  const target = new URL("/", appOrigin);
  if (!code)
    return NextResponse.redirect(
      new URL("/login?error=missing_code", appOrigin),
    );
  const client = await createClient();
  const { error } = await client.auth.exchangeCodeForSession(code);
  return NextResponse.redirect(
    error ? new URL("/login?error=callback", appOrigin) : target,
  );
}

function configuredAppOrigin() {
  const appUrl = process.env.APP_URL;
  if (!appUrl) return null;
  const parsed = new URL(appUrl);
  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
    throw new Error("APP_URL должен использовать HTTPS в production");
  }
  return parsed.origin;
}
