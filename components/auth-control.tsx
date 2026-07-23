"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { KeyRound, LogIn, LogOut, Mail, UserPlus } from "lucide-react";

type Mode = "login" | "signup" | "recovery" | "password";
type SessionUser = { id: string; email: string | null };

export function AuthControl({
  mode = "login",
  variant = "form",
}: {
  mode?: Mode;
  variant?: "form" | "header";
}) {
  if (variant === "header") return <HeaderAuth />;
  return <AuthForm initialMode={mode} />;
}

function HeaderAuth() {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/session", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return null;
        const body = (await response.json()) as { user?: SessionUser | null };
        return body.user ?? null;
      })
      .then(setUser)
      .catch(() => setUser(null));
    return () => controller.abort();
  }, []);

  if (user === undefined) {
    return (
      <span
        className="size-10 animate-pulse rounded-xl bg-white/5"
        aria-label="Проверка авторизации"
      />
    );
  }
  if (!user) {
    return (
      <Link
        className="secondary inline-flex min-h-10 items-center gap-2 px-3 text-sm"
        href="/login"
      >
        <LogIn size={16} /> Войти
      </Link>
    );
  }
  return (
    <button
      className="secondary inline-flex min-h-10 items-center gap-2 px-3 text-sm"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        location.assign("/login");
      }}
      title={user.email ?? "Аккаунт"}
    >
      <LogOut size={16} /> Выйти
    </button>
  );
}

function AuthForm({ initialMode }: { initialMode: Mode }) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const needsEmail = mode !== "password";
  const needsPassword = mode !== "recovery";

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      const payload = {
        ...(needsEmail ? { email } : {}),
        ...(needsPassword ? { password } : {}),
      };
      const response = await fetch(`/api/auth/${endpointFor(mode)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as {
        error?: string;
        confirmationRequired?: boolean;
      };
      if (!response.ok) throw new Error(body.error ?? "Операция не выполнена");
      if (mode === "login") {
        location.assign("/");
        return;
      }
      setMessage(successMessage(mode, body.confirmationRequired));
      if (mode === "password") {
        window.setTimeout(() => location.assign("/"), 800);
      }
    } catch (reason) {
      setMessage(
        reason instanceof Error ? reason.message : "Операция не выполнена",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-5 md:p-7">
      <div className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-[#a98cff] to-[#5dd8ff] text-black">
        {mode === "recovery" ? <Mail /> : <KeyRound />}
      </div>
      <h1 className="mt-5 text-2xl font-black">{titleFor(mode)}</h1>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
        Аккаунт Anime AI Studio защищает проекты, медиафайлы и готовые ролики.
      </p>
      {needsEmail && (
        <label className="mt-6 block text-sm font-semibold">
          Email
          <input
            className="field mt-2"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
      )}
      {needsPassword && (
        <label className="mt-4 block text-sm font-semibold">
          {mode === "password" ? "Новый пароль" : "Пароль"}
          <input
            className="field mt-2"
            type="password"
            minLength={10}
            maxLength={128}
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
      )}
      {message && (
        <p
          role="status"
          className="mt-4 rounded-xl bg-white/5 p-3 text-sm text-[#c8cbd5]"
        >
          {message}
        </p>
      )}
      <button
        className="primary mt-5 inline-flex w-full items-center justify-center gap-2 px-4"
        disabled={busy}
        onClick={() => void submit()}
      >
        {iconFor(mode)}
        {busy ? "Подождите…" : actionFor(mode)}
      </button>
      {mode === "login" && (
        <div className="mt-4 flex flex-wrap justify-between gap-3 text-sm">
          <button className="text-[#ae9cff]" onClick={() => setMode("signup")}>
            Создать аккаунт
          </button>
          <Link className="text-[var(--muted)]" href="/auth/forgot-password">
            Забыли пароль?
          </Link>
        </div>
      )}
      {mode === "signup" && (
        <button
          className="mt-4 text-sm text-[#ae9cff]"
          onClick={() => setMode("login")}
        >
          Уже есть аккаунт — войти
        </button>
      )}
    </section>
  );
}

function endpointFor(mode: Mode) {
  return mode === "signup"
    ? "signup"
    : mode === "recovery"
      ? "recovery"
      : mode === "password"
        ? "password"
        : "login";
}

function titleFor(mode: Mode) {
  if (mode === "signup") return "Создание аккаунта";
  if (mode === "recovery") return "Восстановление пароля";
  if (mode === "password") return "Новый пароль";
  return "Вход в студию";
}

function actionFor(mode: Mode) {
  if (mode === "signup") return "Зарегистрироваться";
  if (mode === "recovery") return "Отправить ссылку";
  if (mode === "password") return "Сохранить пароль";
  return "Войти";
}

function iconFor(mode: Mode) {
  if (mode === "signup") return <UserPlus size={17} />;
  if (mode === "recovery") return <Mail size={17} />;
  return <LogIn size={17} />;
}

function successMessage(mode: Mode, confirmationRequired?: boolean) {
  if (mode === "signup") {
    return confirmationRequired
      ? "Проверьте почту и подтвердите регистрацию."
      : "Аккаунт создан.";
  }
  if (mode === "recovery") {
    return "Если аккаунт существует, письмо для восстановления отправлено.";
  }
  return "Пароль обновлён.";
}
