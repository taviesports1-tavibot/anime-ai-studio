"use client";

import { useState } from "react";
import { LogIn, Sparkles, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function authenticate(mode: "login" | "signup") {
    setBusy(true);
    setMessage(null);
    try {
      const client = createClient();
      const result =
        mode === "login"
          ? await client.auth.signInWithPassword({ email, password })
          : await client.auth.signUp({
              email,
              password,
              options: { emailRedirectTo: `${location.origin}/auth/callback` },
            });
      if (result.error) throw result.error;
      setMessage(
        mode === "signup"
          ? "Проверьте почту и подтвердите регистрацию."
          : "Вход выполнен. Можно перейти на главную.",
      );
      if (mode === "login") location.assign("/");
    } catch (reason) {
      setMessage(
        reason instanceof Error ? reason.message : "Не удалось выполнить вход",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-10">
      <section className="card p-5 md:p-7">
        <div className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-[#a98cff] to-[#5dd8ff] text-black">
          <Sparkles />
        </div>
        <h1 className="mt-5 text-2xl font-black">Вход в студию</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          Проекты и файлы приватны. В production используется Supabase Auth с
          подтверждением email.
        </p>
        <label className="mt-6 block text-sm font-semibold">
          Email
          <input
            className="field mt-2"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="mt-4 block text-sm font-semibold">
          Пароль
          <input
            className="field mt-2"
            type="password"
            minLength={10}
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {message && (
          <p
            role="status"
            className="mt-4 rounded-xl bg-white/5 p-3 text-sm text-[#c8cbd5]"
          >
            {message}
          </p>
        )}
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <button
            className="primary inline-flex items-center justify-center gap-2 px-4"
            disabled={busy}
            onClick={() => void authenticate("login")}
          >
            <LogIn size={17} /> Войти
          </button>
          <button
            className="secondary inline-flex items-center justify-center gap-2 px-4"
            disabled={busy}
            onClick={() => void authenticate("signup")}
          >
            <UserPlus size={17} /> Регистрация
          </button>
        </div>
      </section>
    </div>
  );
}
