import { z } from "zod";
import type {
  CostEstimate,
  TTSProvider,
  TTSResult,
  VoiceRequest,
} from "@/lib/providers/contracts";
import { ProviderError } from "@/lib/providers/errors";

const alignmentSchema = z.object({
  character_end_times_seconds: z.array(z.number().nonnegative()),
});

const speechResponseSchema = z.object({
  audio_base64: z.string().min(1),
  alignment: alignmentSchema.nullable().optional(),
  normalized_alignment: alignmentSchema.nullable().optional(),
});

const voicesResponseSchema = z.object({
  voices: z.array(
    z.object({
      voice_id: z.string(),
      name: z.string(),
      category: z.string().optional(),
      description: z.string().nullable().optional(),
      preview_url: z.string().url().nullable().optional(),
      labels: z.record(z.string(), z.string()).optional(),
    }),
  ),
});

export type ElevenLabsVoice = z.infer<
  typeof voicesResponseSchema
>["voices"][number];

export class ElevenLabsTTSProvider implements TTSProvider {
  readonly name = "ElevenLabs";
  private readonly modelId: string;

  constructor(
    private readonly apiKey: string,
    private readonly baseUrl = process.env.ELEVENLABS_BASE_URL ??
      "https://api.elevenlabs.io",
    modelId = process.env.ELEVENLABS_MODEL_ID ?? "eleven_multilingual_v2",
  ) {
    this.modelId = modelId;
  }

  async estimate(request: VoiceRequest): Promise<CostEstimate> {
    return {
      currency: "USD",
      amount: null,
      isEstimate: true,
      basis: `${request.text.length} символов; ElevenLabs не возвращает цену в долларах до генерации`,
    };
  }

  async listVoices(): Promise<ElevenLabsVoice[]> {
    const response = await this.request("/v2/voices?page_size=100", {
      method: "GET",
      signal: AbortSignal.timeout(15_000),
    });
    return voicesResponseSchema.parse(await response.json()).voices;
  }

  async healthCheck(): Promise<void> {
    const response = await this.request("/v1/user", {
      method: "GET",
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
  }

  async synthesize(
    request: VoiceRequest,
    idempotencyKey: string,
  ): Promise<TTSResult> {
    const response = await this.request(
      `/v1/text-to-speech/${encodeURIComponent(request.voiceId)}/with-timestamps?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-idempotency-key": idempotencyKey,
        },
        body: JSON.stringify({
          text: request.text,
          model_id: this.modelId,
          voice_settings: {
            stability: request.stability,
            similarity_boost: request.similarityBoost,
            style: styleValue(request.style),
            speed: request.speed,
            use_speaker_boost: true,
          },
        }),
        signal: AbortSignal.timeout(120_000),
      },
    );
    const parsed = speechResponseSchema.parse(await response.json());
    const alignment = parsed.normalized_alignment ?? parsed.alignment;
    const durationSeconds = alignment?.character_end_times_seconds.at(-1);
    if (!durationSeconds || durationSeconds <= 0) {
      throw new ProviderError(
        "ElevenLabs не вернул тайминг озвучки. Генерация не сохранена.",
        "ELEVENLABS_INVALID_TIMING",
        502,
        true,
      );
    }
    return {
      audio: decodeBase64(parsed.audio_base64),
      mimeType: "audio/mpeg",
      durationSeconds,
      characterCount: request.text.length,
      providerRequestId: response.headers.get("request-id"),
      actualCost: {
        currency: "USD",
        amount: null,
        isEstimate: false,
        basis:
          "ElevenLabs не вернул фактическую стоимость в долларах; сохранено фактическое число символов",
      },
    };
  }

  private async request(path: string, init: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          accept: "application/json",
          "xi-api-key": this.apiKey,
          ...init.headers,
        },
      });
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "TimeoutError") {
        throw new ProviderError(
          "ElevenLabs не ответил вовремя. Повторите запрос позже.",
          "ELEVENLABS_TIMEOUT",
          504,
          true,
        );
      }
      throw new ProviderError(
        "Не удалось связаться с ElevenLabs.",
        "ELEVENLABS_UNAVAILABLE",
        503,
        true,
      );
    }
    if (response.ok) return response;
    await response.body?.cancel();
    if (response.status === 401) {
      throw new ProviderError(
        "Ключ ElevenLabs недействителен или отозван.",
        "ELEVENLABS_AUTH",
        401,
        false,
      );
    }
    if (response.status === 403) {
      throw new ProviderError(
        "Тариф или ключ ElevenLabs не разрешает эту операцию.",
        "ELEVENLABS_FORBIDDEN",
        403,
        false,
      );
    }
    if (response.status === 422) {
      throw new ProviderError(
        "ElevenLabs отклонил настройки голоса или текст.",
        "ELEVENLABS_VALIDATION",
        422,
        false,
      );
    }
    if (response.status === 429) {
      throw new ProviderError(
        "Лимит ElevenLabs исчерпан или запросов слишком много.",
        "ELEVENLABS_RATE_LIMIT",
        429,
        true,
      );
    }
    const retryable = response.status >= 500;
    throw new ProviderError(
      retryable
        ? "ElevenLabs временно недоступен."
        : "ElevenLabs отклонил запрос.",
      `ELEVENLABS_${response.status}`,
      response.status,
      retryable,
    );
  }
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function styleValue(style: string): number {
  const values: Record<string, number> = {
    спокойный: 0.15,
    энергичный: 0.65,
    драматичный: 0.55,
    юмористический: 0.45,
    загадочный: 0.35,
    эпический: 0.7,
  };
  return values[style.toLowerCase()] ?? 0.35;
}
