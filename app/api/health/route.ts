import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { ElevenLabsTTSProvider } from "@/lib/providers/elevenlabs-tts";
import { ProviderError } from "@/lib/providers/errors";
import { OpenAILLMProvider } from "@/lib/providers/openai-llm";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { getSupabasePublicConfig } from "@/lib/supabase/env";

export type ConnectionState =
  | "configured"
  | "not_configured"
  | "temporarily_unavailable"
  | "configuration_error";

export type ServiceHealth = {
  status: ConnectionState;
  checked: boolean;
  code: string | null;
};

export async function GET(request: Request) {
  const probe = new URL(request.url).searchParams.get("probe") === "1";
  if (probe) {
    const rate = consumeRateLimit(
      `health:${request.headers.get("x-forwarded-for") ?? "local"}`,
      10,
      60_000,
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Слишком много проверок подключений.", retryable: true },
        {
          status: 429,
          headers: { "retry-after": `${rate.retryAfterSeconds}` },
        },
      );
    }
  }
  const providers = probe ? await probeServices() : configuredServices();
  const operational = Object.values(providers).every(
    (service) =>
      service.status === "configured" || service.status === "not_configured",
  );
  return NextResponse.json(
    {
      status: operational ? "ok" : "degraded",
      service: "web",
      timestamp: new Date().toISOString(),
      providers,
    },
    { headers: { "cache-control": "no-store" } },
  );
}

function configuredServices() {
  return {
    openai: configured(
      Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL),
    ),
    elevenlabs: configured(
      Boolean(
        process.env.ELEVENLABS_API_KEY &&
          process.env.ELEVENLABS_DEFAULT_VOICE_ID &&
          process.env.ELEVENLABS_MODEL_ID,
      ),
    ),
    supabase: configured(
      Boolean(
        getSupabasePublicConfig().url &&
          getSupabasePublicConfig().key &&
          process.env.SUPABASE_SERVICE_ROLE_KEY,
      ),
    ),
    queue: configured(
      Boolean(process.env.WORKER_API_URL && process.env.WORKER_SHARED_SECRET),
    ),
    worker: configured(
      Boolean(process.env.WORKER_API_URL && process.env.WORKER_SHARED_SECRET),
    ),
  };
}

function configured(value: boolean): ServiceHealth {
  return {
    status: value ? "configured" : "not_configured",
    checked: false,
    code: value ? null : "MISSING_ENV",
  };
}

async function probeServices() {
  const [openai, elevenlabs, supabase, worker] = await Promise.all([
    probeOpenAI(),
    probeElevenLabs(),
    probeSupabase(),
    probeWorker(),
  ]);
  return {
    openai,
    elevenlabs,
    supabase,
    queue:
      worker.status === "configured"
        ? ({
            status: "configured",
            checked: true,
            code: null,
          } satisfies ServiceHealth)
        : worker,
    worker,
  };
}

async function probeOpenAI(): Promise<ServiceHealth> {
  const key = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!key || !model) return configured(false);
  try {
    await new OpenAILLMProvider(key, model).healthCheck();
    return healthy();
  } catch (reason) {
    return fromProviderError(reason);
  }
}

async function probeElevenLabs(): Promise<ServiceHealth> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (
    !key ||
    !process.env.ELEVENLABS_DEFAULT_VOICE_ID ||
    !process.env.ELEVENLABS_MODEL_ID
  ) {
    return configured(false);
  }
  try {
    await new ElevenLabsTTSProvider(key).healthCheck();
    return healthy();
  } catch (reason) {
    return fromProviderError(reason);
  }
}

async function probeSupabase(): Promise<ServiceHealth> {
  const { url, key: publishableKey } = getSupabasePublicConfig();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey || !serviceRoleKey) return configured(false);
  try {
    const authResponse = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: publishableKey },
      signal: AbortSignal.timeout(8_000),
    });
    if (!authResponse.ok)
      return configurationError(`SUPABASE_AUTH_${authResponse.status}`);
    await authResponse.body?.cancel();
    const admin = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true });
    if (error) return configurationError("SUPABASE_SCHEMA");
    return healthy();
  } catch {
    return unavailable("SUPABASE_UNAVAILABLE");
  }
}

async function probeWorker(): Promise<ServiceHealth> {
  const baseUrl = process.env.WORKER_API_URL;
  if (!baseUrl || !process.env.WORKER_SHARED_SECRET) return configured(false);
  try {
    const response = await fetch(new URL("/health", baseUrl), {
      signal: AbortSignal.timeout(8_000),
      headers: { accept: "application/json" },
    });
    if (!response.ok) return unavailable(`WORKER_${response.status}`);
    const payload = (await response.json()) as {
      status?: string;
      queue?: string;
      ffmpeg?: string;
    };
    if (
      payload.status !== "ok" ||
      payload.queue !== "ok" ||
      payload.ffmpeg !== "ok"
    ) {
      return unavailable("WORKER_DEGRADED");
    }
    return healthy();
  } catch {
    return unavailable("WORKER_UNAVAILABLE");
  }
}

function healthy(): ServiceHealth {
  return { status: "configured", checked: true, code: null };
}

function configurationError(code: string): ServiceHealth {
  return { status: "configuration_error", checked: true, code };
}

function unavailable(code: string): ServiceHealth {
  return { status: "temporarily_unavailable", checked: true, code };
}

function fromProviderError(reason: unknown): ServiceHealth {
  if (reason instanceof ProviderError) {
    return reason.status === 400 ||
      reason.status === 401 ||
      reason.status === 403 ||
      reason.status === 404 ||
      reason.status === 422
      ? configurationError(reason.code)
      : unavailable(reason.code);
  }
  return unavailable("PROVIDER_UNAVAILABLE");
}
