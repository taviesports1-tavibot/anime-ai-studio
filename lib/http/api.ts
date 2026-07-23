import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ProviderError } from "@/lib/providers/errors";

export function apiError(reason: unknown, requestId: string) {
  const message =
    reason instanceof ZodError
      ? "Проверьте заполнение формы"
      : reason instanceof ProviderError
        ? reason.message
        : reason instanceof Error
          ? safeUserMessage(reason.message)
          : "Неизвестная ошибка";
  const status =
    reason instanceof ZodError
      ? 400
      : reason instanceof ProviderError
        ? reason.status
        : 500;
  const retryable =
    reason instanceof ProviderError ? reason.retryable : status >= 500;
  const code =
    reason instanceof ProviderError
      ? reason.code
      : reason instanceof ZodError
        ? "VALIDATION_ERROR"
        : "INTERNAL_ERROR";
  return NextResponse.json(
    { error: message, code, requestId, retryable, charged: false },
    { status },
  );
}

export function requestId(request: Request) {
  const supplied = request.headers.get("x-request-id");
  return supplied && /^[a-zA-Z0-9_-]{8,80}$/u.test(supplied)
    ? supplied
    : crypto.randomUUID();
}

function safeUserMessage(message: string) {
  if (message.length <= 300 && /[а-яё]/iu.test(message)) return message;
  return "Операция не завершена из-за внутренней ошибки. Можно безопасно повторить запрос.";
}
