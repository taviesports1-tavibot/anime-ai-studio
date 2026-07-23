import { describe, expect, it } from "vitest";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as signup } from "@/app/api/auth/signup/route";

describe("auth API", () => {
  it("отклоняет некорректные данные до обращения к провайдеру", async () => {
    const response = await login(
      new Request("http://local/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://local",
        },
        body: JSON.stringify({ email: "bad", password: "short" }),
      }),
    );
    const body = (await response.json()) as { code: string };
    expect(response.status).toBe(400);
    expect(body.code).toBe("AUTH_INVALID_INPUT");
  });

  it("отклоняет запрос регистрации с чужого origin", async () => {
    const response = await signup(
      new Request("http://local/api/auth/signup", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://attacker.example",
        },
        body: JSON.stringify({
          email: "user@example.com",
          password: "strong-password",
        }),
      }),
    );
    const body = (await response.json()) as { code: string };
    expect(response.status).toBe(403);
    expect(body.code).toBe("AUTH_ORIGIN_MISMATCH");
  });

  it("не раскрывает детали конфигурации провайдера", async () => {
    const response = await login(
      new Request("http://local/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://local",
        },
        body: JSON.stringify({
          email: "user@example.com",
          password: "strong-password",
        }),
      }),
    );
    const body = (await response.json()) as { code: string; error: string };
    expect(response.status).toBe(503);
    expect(body.code).toBe("AUTH_NOT_CONFIGURED");
    expect(body.error).not.toMatch(/key|secret|token/iu);
  });
});
