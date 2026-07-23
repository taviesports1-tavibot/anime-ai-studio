import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const target = new URL("/", url.origin);
  if (!code) return NextResponse.redirect(new URL("/login?error=missing_code", url.origin));
  const client = await createClient();
  const { error } = await client.auth.exchangeCodeForSession(code);
  return NextResponse.redirect(error ? new URL("/login?error=callback", url.origin) : target);
}
