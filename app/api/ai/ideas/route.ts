import { NextResponse } from "next/server";
import { z } from "zod";
import { projectBriefSchema } from "@/lib/domain/project";
import { apiError, requestId } from "@/lib/http/api";
import { getLLMProvider } from "@/lib/providers";
import { requestUser } from "@/lib/auth/request-user";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { recordApiUsage } from "@/lib/usage";
import { assertWithinCostLimits } from "@/lib/cost-limits";

const productionBodySchema = z.object({
  projectId: z.string().uuid(),
  idempotencyKey: z.string().uuid(),
  brief: projectBriefSchema,
});
const bodySchema = z.union([productionBodySchema, projectBriefSchema]);

export async function POST(request: Request) {
  const id = requestId(request);
  const rate = consumeRateLimit(
    `ideas:${request.headers.get("x-forwarded-for") ?? "local"}`,
    10,
    60_000,
  );
  if (!rate.allowed)
    return NextResponse.json(
      {
        error: "Слишком много запросов. Попробуйте позже.",
        requestId: id,
        retryable: true,
        charged: false,
      },
      { status: 429, headers: { "retry-after": `${rate.retryAfterSeconds}` } },
    );
  try {
    const body = bodySchema.parse(await request.json());
    const brief = "brief" in body ? body.brief : body;
    const projectId = "projectId" in body ? body.projectId : null;
    const idempotencyKey =
      "idempotencyKey" in body ? body.idempotencyKey : crypto.randomUUID();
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
      const { data: replay } = await context.client
        .from("api_usage")
        .select("status")
        .eq("provider", "OpenAI")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (replay?.status === "succeeded") {
        const { data: savedIdeas } = await context.client
          .from("ideas")
          .select(
            "id,title,description,hook,format,spoiler_level,duration_seconds,fact_risk,copyright_risk",
          )
          .eq("project_id", projectId)
          .eq("generation_key", idempotencyKey)
          .order("created_at");
        if (savedIdeas?.length === 5) {
          return NextResponse.json({
            ideas: savedIdeas.map(fromIdeaRow),
            provider: "OpenAI",
            requestId: id,
            idempotentReplay: true,
          });
        }
      }
      await assertWithinCostLimits(context.client, projectId);
      await context.client
        .from("projects")
        .update({ status: "generating_ideas" })
        .eq("id", projectId);
    }
    const provider = getLLMProvider();
    const result = await provider.generateIdeas(brief, idempotencyKey);
    if (context && projectId) {
      const { error } = await context.client.from("ideas").insert(
        result.data.map((idea) => ({
          id: idea.id,
          owner_id: context.user.id,
          project_id: projectId,
          title: idea.title,
          description: idea.description,
          hook: idea.hook,
          format: idea.format,
          spoiler_level: idea.spoilerLevel,
          duration_seconds: idea.durationSeconds,
          fact_risk: idea.factRisk,
          copyright_risk: idea.copyrightRisk,
          provider: provider.name,
          generation_key: idempotencyKey,
        })),
      );
      if (error) throw error;
      await recordApiUsage({
        client: context.client,
        ownerId: context.user.id,
        projectId,
        operation: "generate_ideas",
        provider: provider.name,
        idempotencyKey,
        usage: result.usage,
        status: "succeeded",
      });
      await context.client
        .from("projects")
        .update({ status: "draft", current_step: 2 })
        .eq("id", projectId);
    }
    return NextResponse.json({
      ideas: result.data,
      provider: provider.name,
      usage: result.usage,
      requestId: id,
    });
  } catch (reason) {
    return apiError(reason, id);
  }
}

function fromIdeaRow(row: {
  id: string;
  title: string;
  description: string;
  hook: string;
  format: string;
  spoiler_level: string;
  duration_seconds: number;
  fact_risk: "низкий" | "средний" | "высокий";
  copyright_risk: "низкий" | "средний" | "высокий";
}) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    hook: row.hook,
    format: row.format,
    spoilerLevel: row.spoiler_level,
    durationSeconds: row.duration_seconds,
    factRisk: row.fact_risk,
    copyrightRisk: row.copyright_risk,
  };
}
