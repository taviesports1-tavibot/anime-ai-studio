import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { apiError, requestId } from "@/lib/http/api";
import { enqueueRenderMessage } from "@/lib/queue/postgres";

const bodySchema = z.object({ projectId: z.string().uuid(), idempotencyKey: z.string().uuid() });

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const { client, user } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const { data: project, error: projectError } = await client.from("projects").select("id,status").eq("id", body.projectId).single();
    if (projectError || !project) throw new Error("Проект не найден или недоступен");
    const { data: limit } = await client.from("cost_limits").select("daily_limit_usd,monthly_limit_usd,project_limit_usd").single();
    if (!limit) throw new Error("Сначала настройте лимиты расходов");
    const { data: existing } = await client.from("render_jobs").select("id,status").eq("idempotency_key", body.idempotencyKey).maybeSingle();
    if (existing) return NextResponse.json({ job: existing, requestId: id, idempotentReplay: true });
    const { data: job, error } = await client.from("render_jobs").insert({
      owner_id: user.id, project_id: body.projectId, idempotency_key: body.idempotencyKey,
    }).select("id,status,progress,stage").single();
    if (error) throw error;
    await enqueueRenderMessage({ renderJobId: job.id, ownerId: user.id, projectId: body.projectId });
    await client.from("projects").update({ status: "queued_for_render" }).eq("id", body.projectId);
    return NextResponse.json({ job, requestId: id }, { status: 202 });
  } catch (reason) { return apiError(reason, id); }
}
