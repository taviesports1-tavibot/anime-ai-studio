import { createClient } from "@/lib/supabase/server";
import {
  assertAuthRequest,
  authError,
  authJson,
  credentialsSchema,
} from "@/lib/auth/api";

export async function POST(request: Request) {
  try {
    assertAuthRequest(request, "login");
    const credentials = credentialsSchema.parse(await request.json());
    const client = await createClient();
    const { data, error } = await client.auth.signInWithPassword(credentials);
    if (error || !data.user) throw error ?? new Error("Вход не выполнен");
    return authJson({
      user: { id: data.user.id, email: data.user.email ?? null },
    });
  } catch (reason) {
    return authError(reason);
  }
}
