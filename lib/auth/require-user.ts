import { createClient } from "@/lib/supabase/server";

export async function requireUser() {
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("Требуется авторизация");
  return { client, user: data.user };
}
