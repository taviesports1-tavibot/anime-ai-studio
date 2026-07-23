import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeRateLimit } from "@/lib/security/rate-limit";

export const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(128),
});

export const emailSchema = z.object({
  email: z.string().trim().email().max(254),
});

export const passwordSchema = z.object({
  password: z.string().min(10).max(128),
});

export class AuthApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

export function assertAuthRequest(request: Request, action: string) {
  assertSameOrigin(request);
  const address =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = consumeRateLimit(`auth:${action}:${address}`, 10, 60_000);
  if (!rate.allowed) {
    throw new AuthApiError(
      "Слишком много попыток. Попробуйте позже.",
      429,
      "AUTH_RATE_LIMIT",
    );
  }
}

export function appOrigin(request: Request) {
  const configured = process.env.APP_URL?.trim();
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new AuthApiError(
        "Адрес приложения не настроен.",
        503,
        "AUTH_NOT_CONFIGURED",
      );
    }
    return new URL(request.url).origin;
  }
  const parsed = new URL(configured);
  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
    throw new AuthApiError(
      "Адрес приложения настроен небезопасно.",
      503,
      "AUTH_NOT_CONFIGURED",
    );
  }
  return parsed.origin;
}

export function authJson(
  body: Record<string, unknown>,
  init?: { status?: number; headers?: HeadersInit },
) {
  const response = NextResponse.json(body, { status: init?.status ?? 200 });
  response.headers.set("cache-control", "private, no-store");
  response.headers.set("pragma", "no-cache");
  if (init?.headers) {
    new Headers(init.headers).forEach((value, name) =>
      response.headers.set(name, value),
    );
  }
  return response;
}

export function authError(reason: unknown) {
  if (reason instanceof AuthApiError) {
    return authJson(
      { error: reason.message, code: reason.code },
      { status: reason.status },
    );
  }
  if (reason instanceof z.ZodError) {
    return authJson(
      { error: "Проверьте email и пароль.", code: "AUTH_INVALID_INPUT" },
      { status: 400 },
    );
  }
  const message = reason instanceof Error ? reason.message.toLowerCase() : "";
  if (message.includes("supabase") || message.includes("fetch failed")) {
    return authJson(
      {
        error: "Авторизация временно не настроена.",
        code: "AUTH_NOT_CONFIGURED",
      },
      { status: 503 },
    );
  }
  return authJson(
    {
      error: "Не удалось выполнить операцию. Попробуйте ещё раз.",
      code: "AUTH_FAILED",
    },
    { status: 400 },
  );
}

function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const expected = process.env.APP_URL
    ? new URL(process.env.APP_URL).origin
    : new URL(request.url).origin;
  if (new URL(origin).origin !== expected) {
    throw new AuthApiError("Запрос отклонён.", 403, "AUTH_ORIGIN_MISMATCH");
  }
}
