import type { User } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth/require-user";
import type { createClient } from "@/lib/supabase/server";
import { getSupabasePublicConfig } from "@/lib/supabase/env";

export type RequestUser = {
  client: Awaited<ReturnType<typeof createClient>>;
  user: User;
};

export function isSupabaseConfigured(): boolean {
  const { url, key } = getSupabasePublicConfig();
  return Boolean(url && key);
}

export async function requestUser(): Promise<RequestUser | null> {
  if (isSupabaseConfigured()) return requireUser();
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Supabase не настроен. Регистрация и сохранение проектов недоступны.",
    );
  }
  return null;
}
