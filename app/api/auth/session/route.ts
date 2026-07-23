import { createClient } from "@/lib/supabase/server";
import { authError, authJson } from "@/lib/auth/api";

export async function GET() {
  try {
    const client = await createClient();
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    return authJson({
      user: data.user
        ? { id: data.user.id, email: data.user.email ?? null }
        : null,
    });
  } catch (reason) {
    return authError(reason);
  }
}
