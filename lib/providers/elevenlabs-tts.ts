import type { CostEstimate, TTSProvider, VoiceRequest } from "@/lib/providers/contracts";

export class ElevenLabsTTSProvider implements TTSProvider {
  readonly name = "ElevenLabs";
  constructor(private readonly apiKey: string, private readonly baseUrl = process.env.ELEVENLABS_BASE_URL ?? "https://api.elevenlabs.io") {}

  async estimate(request: VoiceRequest): Promise<CostEstimate> {
    return { currency: "USD", amount: null, isEstimate: true, basis: `${request.text.length} символов; точная цена не возвращена провайдером` };
  }

  async synthesize(request: VoiceRequest, idempotencyKey: string) {
    const response = await fetch(`${this.baseUrl}/v1/text-to-speech/${encodeURIComponent(request.voiceId)}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "audio/mpeg",
        "xi-api-key": this.apiKey,
        "x-idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({
        text: request.text,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: request.stability,
          similarity_boost: 0.7,
          style: styleValue(request.style),
          speed: request.speed,
          use_speaker_boost: true,
        },
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) throw new Error(`TTS_PROVIDER_ERROR_${response.status}`);
    const audio = new Uint8Array(await response.arrayBuffer());
    return { audio, mimeType: "audio/mpeg", actualCost: { currency: "USD" as const, amount: null, isEstimate: false, basis: "Провайдер не вернул фактическую стоимость в ответе" } };
  }
}

function styleValue(style: string) {
  const values: Record<string, number> = { спокойный: 0.15, энергичный: 0.65, драматичный: 0.55, юмористический: 0.45, загадочный: 0.35, эпический: 0.7 };
  return values[style.toLowerCase()] ?? 0.35;
}
