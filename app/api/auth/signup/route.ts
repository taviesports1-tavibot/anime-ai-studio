import { createClient } from "@/lib/supabase/server";
import {
  appOrigin,
  assertAuthRequest,
  authError,
  authJson,
  credentialsSchema,
} from "@/lib/auth/api";

export async function POST(request: Request) {
  try {
    assertAuthRequest(request, "signup");
    const credentials = credentialsSchema.parse(await request.json());
    const client = await createClient();
    const { data, error } = await client.auth.signUp({
      ...credentials,
      options: {
        emailRedirectTo: `${appOrigin(request)}/auth/callback`,
      },
    });
    if (error) throw error;
    return authJson(
      {
        user: data.user
          ? { id: data.user.id, email: data.user.email ?? null }
          : null,
        confirmationRequired: !data.session,
      },
      { status: 201 },
    );
  } catch (reason) {
    return authError(reason);
  }
}
