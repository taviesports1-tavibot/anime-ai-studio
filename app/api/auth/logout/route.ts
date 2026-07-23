import { createClient } from "@/lib/supabase/server";
import { assertAuthRequest, authError, authJson } from "@/lib/auth/api";

export async function POST(request: Request) {
  try {
    assertAuthRequest(request, "logout");
    const client = await createClient();
    const { error } = await client.auth.signOut();
    if (error) throw error;
    return authJson({ signedOut: true });
  } catch (reason) {
    return authError(reason);
  }
}
