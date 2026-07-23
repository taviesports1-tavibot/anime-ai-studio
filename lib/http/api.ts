import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function apiError(reason: unknown, requestId: string) {
  const message = reason instanceof ZodError
    ? "Проверьте заполнение формы"
    : reason instanceof Error
      ? reason.message
      : "Неизвестная ошибка";
  const status = reason instanceof ZodError ? 400 : 500;
  return NextResponse.json({ error: message, requestId, retryable: status >= 500, charged: false }, { status });
}

export function requestId(request: Request) {
  return request.headers.get("x-request-id")?.slice(0, 80) ?? crypto.randomUUID();
}
