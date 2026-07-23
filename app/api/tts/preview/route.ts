import { requestUser } from "@/lib/auth/request-user";
import { apiError, requestId } from "@/lib/http/api";
import { ElevenLabsTTSProvider } from "@/lib/providers/elevenlabs-tts";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { previewRequestSchema } from "@/lib/tts/schema";
import { recordApiUsage } from "@/lib/usage";
import { assertWithinCostLimits } from "@/lib/cost-limits";

export async function POST(request: Request) {
  const id = requestId(request);
  const rate = consumeRateLimit(
    `tts-preview:${request.headers.get("x-forwarded-for") ?? "local"}`,
    8,
    60_000,
  );
  if (!rate.allowed)
    return Response.json(
      { error: "Слишком много предпрослушиваний.", requestId: id },
      { status: 429 },
    );
  try {
    const context = await requestUser();
    if (!context) throw new Error("Supabase не настроен");
    const body = previewRequestSchema.parse(await request.json());
    const key = process.env.ELEVENLABS_API_KEY;
    if (!key) throw new Error("ELEVENLABS_API_KEY не настроен");
    if (body.projectId) {
      const { data: project } = await context.client
        .from("projects")
        .select("id")
        .eq("id", body.projectId)
        .single();
      if (!project) throw new Error("Проект не найден или недоступен");
    }
    await assertWithinCostLimits(context.client, body.projectId ?? null);
    const provider = new ElevenLabsTTSProvider(key);
    const result = await provider.synthesize(body, body.idempotencyKey);
    await recordApiUsage({
      client: context.client,
      ownerId: context.user.id,
      projectId: body.projectId ?? null,
      operation: "tts_preview",
      provider: provider.name,
      idempotencyKey: body.idempotencyKey,
      usage: {
        inputUnits: result.characterCount,
        outputUnits: null,
        actualCostUsd: result.actualCost.amount,
        providerRequestId: result.providerRequestId,
        model: process.env.ELEVENLABS_MODEL_ID ?? "eleven_multilingual_v2",
      },
      status: "succeeded",
    });
    return new Response(Uint8Array.from(result.audio).buffer, {
      headers: {
        "cache-control": "no-store",
        "content-type": result.mimeType,
        "x-audio-duration-seconds": result.durationSeconds.toFixed(3),
        "x-request-id": id,
      },
    });
  } catch (reason) {
    return apiError(reason, id);
  }
}
