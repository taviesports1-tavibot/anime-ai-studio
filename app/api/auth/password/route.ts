import { createClient } from "@/lib/supabase/server";
import {
  assertAuthRequest,
  AuthApiError,
  authError,
  authJson,
  passwordSchema,
} from "@/lib/auth/api";

export async function POST(request: Request) {
  try {
    assertAuthRequest(request, "password");
    const { password } = passwordSchema.parse(await request.json());
    const client = await createClient();
    const { data: auth, error: userError } = await client.auth.getUser();
    if (userError || !auth.user) {
      throw new AuthApiError(
        "Ссылка восстановления недействительна или устарела.",
        401,
        "AUTH_SESSION_REQUIRED",
      );
    }
    const { error } = await client.auth.updateUser({ password });
    if (error) throw error;
    return authJson({ updated: true });
  } catch (reason) {
    return authError(reason);
  }
}
