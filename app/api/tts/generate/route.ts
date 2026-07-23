import { NextResponse } from "next/server";
import { requestUser } from "@/lib/auth/request-user";
import { apiError, requestId } from "@/lib/http/api";
import { ElevenLabsTTSProvider } from "@/lib/providers/elevenlabs-tts";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { generationRequestSchema } from "@/lib/tts/schema";
import { recordApiUsage } from "@/lib/usage";
import { assertWithinCostLimits } from "@/lib/cost-limits";

export async function POST(request: Request) {
  const id = requestId(request);
  const rate = consumeRateLimit(
    `tts-generate:${request.headers.get("x-forwarded-for") ?? "local"}`,
    4,
    60_000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Лимит генерации озвучки временно исчерпан.",
        requestId: id,
        retryable: true,
        charged: false,
      },
      { status: 429 },
    );
  }
  try {
    const context = await requestUser();
    if (!context) throw new Error("Supabase не настроен");
    const body = generationRequestSchema.parse(await request.json());
    const key = process.env.ELEVENLABS_API_KEY;
    if (!key) throw new Error("ELEVENLABS_API_KEY не настроен");
    const { data: project } = await context.client
      .from("projects")
      .select("id")
      .eq("id", body.projectId)
      .single();
    if (!project) throw new Error("Проект не найден или недоступен");
    const { data: existing } = await context.client
      .from("voiceovers")
      .select("id,status,storage_path,duration_seconds,mime_type")
      .eq("idempotency_key", body.idempotencyKey)
      .maybeSingle();
    if (existing?.status === "completed") {
      return NextResponse.json({
        voiceover: existing,
        requestId: id,
        idempotentReplay: true,
      });
    }
    await assertWithinCostLimits(context.client, body.projectId);
    const provider = new ElevenLabsTTSProvider(key);
    const estimate = await provider.estimate(body);
    const voiceoverId = existing?.id ?? crypto.randomUUID();
    if (!existing) {
      const { error: createError } = await context.client
        .from("voiceovers")
        .insert({
          id: voiceoverId,
          owner_id: context.user.id,
          project_id: body.projectId,
          provider: provider.name,
          idempotency_key: body.idempotencyKey,
          status: "processing",
          estimated_cost_usd: estimate.amount,
        });
      if (createError) throw createError;
    }
    const result = await provider.synthesize(body, body.idempotencyKey);
    const storagePath = `${context.user.id}/${body.projectId}/${voiceoverId}/voiceover.mp3`;
    const { error: uploadError } = await context.client.storage
      .from("voiceovers")
      .upload(storagePath, result.audio, {
        contentType: result.mimeType,
        upsert: false,
      });
    if (uploadError) throw uploadError;
    const { data: voiceover, error: updateError } = await context.client
      .from("voiceovers")
      .update({
        storage_path: storagePath,
        mime_type: result.mimeType,
        duration_seconds: result.durationSeconds,
        status: "completed",
        actual_cost_usd: result.actualCost.amount,
        provider_request_id: result.providerRequestId,
        character_count: result.characterCount,
      })
      .eq("id", voiceoverId)
      .select("id,status,storage_path,duration_seconds,mime_type")
      .single();
    if (updateError) throw updateError;
    await recordApiUsage({
      client: context.client,
      ownerId: context.user.id,
      projectId: body.projectId,
      operation: "tts_generate",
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
    await context.client
      .from("projects")
      .update({ status: "awaiting_media", current_step: 5 })
      .eq("id", body.projectId);
    await context.client.from("notifications").insert({
      owner_id: context.user.id,
      project_id: body.projectId,
      type: "voiceover_ready",
      title: "Озвучка готова",
      message: "Озвучку можно прослушать и использовать при рендере.",
    });
    return NextResponse.json(
      { voiceover, estimate, requestId: id },
      { status: 201 },
    );
  } catch (reason) {
    return apiError(reason, id);
  }
}
