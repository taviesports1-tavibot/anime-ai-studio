import { NextResponse } from "next/server";
import { z } from "zod";
import { ideaSchema, projectBriefSchema } from "@/lib/domain/project";
import { apiError, requestId } from "@/lib/http/api";
import { getLLMProvider } from "@/lib/providers";
import { requestUser } from "@/lib/auth/request-user";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { recordApiUsage } from "@/lib/usage";
import { assertWithinCostLimits } from "@/lib/cost-limits";

const bodySchema = z.object({
  brief: projectBriefSchema,
  idea: ideaSchema,
  projectId: z.string().uuid().optional(),
  idempotencyKey: z
    .string()
    .uuid()
    .default(() => crypto.randomUUID()),
});

export async function POST(request: Request) {
  const id = requestId(request);
  const rate = consumeRateLimit(
    `script:${request.headers.get("x-forwarded-for") ?? "local"}`,
    8,
    60_000,
  );
  if (!rate.allowed)
    return NextResponse.json(
      {
        error: "Лимит генерации временно исчерпан.",
        requestId: id,
        retryable: true,
        charged: false,
      },
      { status: 429 },
    );
  try {
    const { brief, idea, projectId, idempotencyKey } = bodySchema.parse(
      await request.json(),
    );
    const context = await requestUser();
    if (context && !projectId)
      throw new Error("Для production-генерации сначала создайте проект");
    if (context && projectId) {
      const { data: project } = await context.client
        .from("projects")
        .select("id")
        .eq("id", projectId)
        .single();
      if (!project) throw new Error("Проект не найден или недоступен");
      const { data: existing } = await context.client
        .from("scripts")
        .select(
          "text,estimated_seconds,spoiler_warning,repeated_phrases,long_sentences,words_per_minute",
        )
        .eq("project_id", projectId)
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (existing) {
        const { data: claims } = await context.client
          .from("script_claims")
          .select("claim_text")
          .eq("project_id", projectId)
          .eq("script_generation_key", idempotencyKey);
        return NextResponse.json({
          script: {
            text: existing.text,
            estimatedSeconds: Number(existing.estimated_seconds),
            spoilerWarning: existing.spoiler_warning,
            claimsToVerify: claims?.map((claim) => claim.claim_text) ?? [],
            repeatedPhrases: existing.repeated_phrases ?? [],
            longSentences: existing.long_sentences ?? [],
            wordsPerMinute: Number(existing.words_per_minute),
          },
          provider: "OpenAI",
          requestId: id,
          idempotentReplay: true,
        });
      }
      await assertWithinCostLimits(context.client, projectId);
      await context.client
        .from("projects")
        .update({ status: "generating_script" })
        .eq("id", projectId);
    }
    const provider = getLLMProvider();
    const result = await provider.generateScript(brief, idea, idempotencyKey);
    if (context && projectId) {
      const { data: saved, error } = await context.client
        .from("scripts")
        .upsert(
          {
            owner_id: context.user.id,
            project_id: projectId,
            text: result.data.text,
            estimated_seconds: result.data.estimatedSeconds,
            spoiler_warning: result.data.spoilerWarning,
            provider: provider.name,
            idempotency_key: idempotencyKey,
            repeated_phrases: result.data.repeatedPhrases,
            long_sentences: result.data.longSentences,
            words_per_minute: result.data.wordsPerMinute,
          },
          { onConflict: "project_id" },
        )
        .select("id,current_version")
        .single();
      if (error || !saved)
        throw error ?? new Error("Не удалось сохранить сценарий");
      await context.client.from("script_versions").insert({
        owner_id: context.user.id,
        script_id: saved.id,
        version: saved.current_version,
        text: result.data.text,
        change_reason: "initial_generation",
        idempotency_key: idempotencyKey,
      });
      if (result.data.claimsToVerify.length) {
        await context.client.from("script_claims").insert(
          result.data.claimsToVerify.map((claim) => ({
            owner_id: context.user.id,
            project_id: projectId,
            script_id: saved.id,
            script_generation_key: idempotencyKey,
            claim_text: claim,
          })),
        );
      }
      await context.client
        .from("ideas")
        .update({ selected: true })
        .eq("id", idea.id)
        .eq("project_id", projectId);
      await recordApiUsage({
        client: context.client,
        ownerId: context.user.id,
        projectId,
        operation: "generate_script",
        provider: provider.name,
        idempotencyKey,
        usage: result.usage,
        status: "succeeded",
      });
      await context.client
        .from("projects")
        .update({ status: "awaiting_script_review", current_step: 3 })
        .eq("id", projectId);
    }
    return NextResponse.json({
      script: result.data,
      provider: provider.name,
      usage: result.usage,
      requestId: id,
    });
  } catch (reason) {
    return apiError(reason, id);
  }
}
