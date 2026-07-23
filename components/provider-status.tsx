"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import type { ConnectionState, ServiceHealth } from "@/app/api/health/route";

type HealthPayload = {
  providers: {
    openai: ServiceHealth;
    elevenlabs: ServiceHealth;
    worker: ServiceHealth;
  };
};

const labels: Record<ConnectionState, string> = {
  configured: "настроен",
  not_configured: "не настроен",
  temporarily_unavailable: "временно недоступен",
  configuration_error: "ошибка конфигурации",
};

const colors: Record<ConnectionState, string> = {
  configured: "text-emerald-300",
  not_configured: "text-amber-300",
  temporarily_unavailable: "text-sky-300",
  configuration_error: "text-rose-300",
};

const initial: HealthPayload["providers"] = {
  openai: { status: "not_configured", checked: false, code: null },
  elevenlabs: { status: "not_configured", checked: false, code: null },
  worker: { status: "not_configured", checked: false, code: null },
};

export function ProviderStatus() {
  const [providers, setProviders] = useState(initial);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function check() {
    setChecking(true);
    setMessage(null);
    try {
      const response = await fetch("/api/health?probe=1", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Не удалось проверить подключения");
      const payload = (await response.json()) as HealthPayload;
      setProviders(payload.providers);
    } catch {
      setMessage("Проверка временно недоступна");
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void fetch("/api/health?probe=1", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Не удалось проверить подключения");
        return response.json() as Promise<HealthPayload>;
      })
      .then((payload) => {
        if (active) setProviders(payload.providers);
      })
      .catch(() => {
        if (active) setMessage("Проверка временно недоступна");
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  return (
    <>
      <div className="mt-4 space-y-2 text-sm">
        <Status name="OpenAI" service={providers.openai} />
        <Status name="ElevenLabs" service={providers.elevenlabs} />
        <Status name="Worker / FFmpeg" service={providers.worker} />
      </div>
      <button
        className="secondary mt-3 inline-flex w-full items-center justify-center gap-2 px-3 text-xs"
        disabled={checking}
        onClick={() => void check()}
        type="button"
      >
        <RefreshCw className={checking ? "animate-spin" : ""} size={15} />
        Проверить подключения
      </button>
      {message && (
        <p className="mt-2 text-xs text-rose-300" role="status">
          {message}
        </p>
      )}
    </>
  );
}

function Status({ name, service }: { name: string; service: ServiceHealth }) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-black/20 px-3 py-2">
      <span>{name}</span>
      <span className={`text-xs ${colors[service.status]}`}>
        {labels[service.status]}
      </span>
    </div>
  );
}
