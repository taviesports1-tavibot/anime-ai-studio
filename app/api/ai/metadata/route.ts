import { NextResponse } from "next/server";
import { z } from "zod";
import {
  generatedMetadataSchema,
  projectBriefSchema,
  scriptSchema,
} from "@/lib/domain/project";
import { requestUser } from "@/lib/auth/request-user";
import { apiError, requestId } from "@/lib/http/api";
import { getLLMProvider } from "@/lib/providers";
import { recordApiUsage } from "@/lib/usage";
import { assertWithinCostLimits } from "@/lib/cost-limits";

const bodySchema = z.object({
  projectId: z.string().uuid(),
  brief: projectBriefSchema,
  script: scriptSchema,
  idempotencyKey: z.string().uuid(),
});

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const context = await requestUser();
    if (!context) throw new Error("Supabase не настроен");
    const body = bodySchema.parse(await request.json());
    const { data: project } = await context.client
      .from("projects")
      .select("id")
      .eq("id", body.projectId)
      .single();
    if (!project) throw new Error("Проект не найден или недоступен");
    const { data: replay } = await context.client
      .from("publication_metadata")
      .select("payload")
      .eq("project_id", body.projectId)
      .eq("idempotency_key", body.idempotencyKey)
      .maybeSingle();
    if (replay) {
      return NextResponse.json({
        metadata: generatedMetadataSchema.parse(replay.payload),
        requestId: id,
        idempotentReplay: true,
      });
    }
    await assertWithinCostLimits(context.client, body.projectId);
    const provider = getLLMProvider();
    const result = await provider.generateMetadata(
      body.brief,
      body.script,
      body.idempotencyKey,
    );
    const { error } = await context.client.from("publication_metadata").insert({
      owner_id: context.user.id,
      project_id: body.projectId,
      provider: provider.name,
      idempotency_key: body.idempotencyKey,
      payload: result.data,
    });
    if (error) throw error;
    await recordApiUsage({
      client: context.client,
      ownerId: context.user.id,
      projectId: body.projectId,
      operation: "generate_metadata",
      provider: provider.name,
      idempotencyKey: body.idempotencyKey,
      usage: result.usage,
      status: "succeeded",
    });
    return NextResponse.json({
      metadata: result.data,
      usage: result.usage,
      provider: provider.name,
      requestId: id,
    });
  } catch (reason) {
    return apiError(reason, id);
  }
}
