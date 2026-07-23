import { createClient } from "@/lib/supabase/server";
import {
  appOrigin,
  assertAuthRequest,
  authError,
  authJson,
  emailSchema,
} from "@/lib/auth/api";

export async function POST(request: Request) {
  try {
    assertAuthRequest(request, "recovery");
    const { email } = emailSchema.parse(await request.json());
    const client = await createClient();
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: `${appOrigin(request)}/auth/update-password`,
    });
    if (error) throw error;
    return authJson({ sent: true });
  } catch (reason) {
    return authError(reason);
  }
}
