import { NextResponse } from "next/server";
import { z } from "zod";
import { requestUser } from "@/lib/auth/request-user";
import { apiError, requestId } from "@/lib/http/api";
import { getLLMProvider } from "@/lib/providers";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { recordApiUsage } from "@/lib/usage";
import { assertWithinCostLimits } from "@/lib/cost-limits";

const bodySchema = z.object({
  projectId: z.string().uuid(),
  text: z.string().min(1).max(20_000),
  instruction: z.string().min(1).max(500),
  idempotencyKey: z.string().uuid(),
});

export async function POST(request: Request) {
  const id = requestId(request);
  const rate = consumeRateLimit(
    `rewrite:${request.headers.get("x-forwarded-for") ?? "local"}`,
    12,
    60_000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Лимит правок временно исчерпан.",
        requestId: id,
        retryable: true,
        charged: false,
      },
      { status: 429 },
    );
  }
  try {
    const context = await requestUser();
    if (!context)
      throw new Error(
        "Переписывание через mock доступно только после создания сценария вручную",
      );
    const body = bodySchema.parse(await request.json());
    const { data: script } = await context.client
      .from("scripts")
      .select(
        "id,current_version,estimated_seconds,spoiler_warning,repeated_phrases,long_sentences,words_per_minute",
      )
      .eq("project_id", body.projectId)
      .single();
    if (!script) throw new Error("Сценарий не найден или недоступен");
    const { data: replay } = await context.client
      .from("script_versions")
      .select("text")
      .eq("idempotency_key", body.idempotencyKey)
      .maybeSingle();
    if (replay) {
      return NextResponse.json({
        script: {
          text: replay.text,
          estimatedSeconds: Number(script.estimated_seconds),
          spoilerWarning: script.spoiler_warning,
          claimsToVerify: [],
          repeatedPhrases: script.repeated_phrases ?? [],
          longSentences: script.long_sentences ?? [],
          wordsPerMinute: Number(script.words_per_minute),
        },
        requestId: id,
        idempotentReplay: true,
      });
    }
    await assertWithinCostLimits(context.client, body.projectId);

    const provider = getLLMProvider();
    const result = await provider.rewriteScript(
      body.text,
      body.instruction,
      body.idempotencyKey,
    );
    const nextVersion = script.current_version + 1;
    const { error: versionError } = await context.client
      .from("script_versions")
      .insert({
        owner_id: context.user.id,
        script_id: script.id,
        version: nextVersion,
        text: result.data.text,
        change_reason: body.instruction,
        idempotency_key: body.idempotencyKey,
      });
    if (versionError) throw versionError;
    const { error: updateError } = await context.client
      .from("scripts")
      .update({
        current_version: nextVersion,
        text: result.data.text,
        estimated_seconds: result.data.estimatedSeconds,
        spoiler_warning: result.data.spoilerWarning,
        repeated_phrases: result.data.repeatedPhrases,
        long_sentences: result.data.longSentences,
        words_per_minute: result.data.wordsPerMinute,
      })
      .eq("id", script.id);
    if (updateError) throw updateError;
    await recordApiUsage({
      client: context.client,
      ownerId: context.user.id,
      projectId: body.projectId,
      operation: "rewrite_script",
      provider: provider.name,
      idempotencyKey: body.idempotencyKey,
      usage: result.usage,
      status: "succeeded",
    });
    return NextResponse.json({
      script: result.data,
      usage: result.usage,
      provider: provider.name,
      requestId: id,
    });
  } catch (reason) {
    return apiError(reason, id);
  }
}
