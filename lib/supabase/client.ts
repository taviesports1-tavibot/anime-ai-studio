import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicConfig } from "@/lib/supabase/env";

export function createClient() {
  const { url, key } = getSupabasePublicConfig();
  if (!url || !key) throw new Error("Supabase не настроен");
  return createBrowserClient(url, key);
}
