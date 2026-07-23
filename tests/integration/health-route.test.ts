import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/health/route";

const healthEnvironment = [
  "OPENAI_API_KEY",
  "OPENAI_MODEL",
  "ELEVENLABS_API_KEY",
  "ELEVENLABS_DEFAULT_VOICE_ID",
  "ELEVENLABS_MODEL_ID",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "WORKER_API_URL",
  "WORKER_SHARED_SECRET",
] as const;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/health", () => {
  it("возвращает безопасные статусы без значений секретов", async () => {
    for (const name of healthEnvironment) vi.stubEnv(name, "");

    const response = await GET(new Request("http://local/api/health"));
    const body = (await response.json()) as {
      status: string;
      providers: Record<
        string,
        { status: string; checked: boolean; code: string | null }
      >;
    };
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(Object.keys(body.providers).sort()).toEqual([
      "elevenlabs",
      "openai",
      "queue",
      "supabase",
      "worker",
    ]);
    for (const provider of Object.values(body.providers)) {
      expect(provider).toEqual({
        status: "not_configured",
        checked: false,
        code: "MISSING_ENV",
      });
    }
    for (const name of healthEnvironment) {
      expect(serialized).not.toContain(name);
    }
  });
});
