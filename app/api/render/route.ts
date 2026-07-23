import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { apiError, requestId } from "@/lib/http/api";
import { enqueueRenderMessage } from "@/lib/queue/worker";
import { assertWithinCostLimits } from "@/lib/cost-limits";

const bodySchema = z.object({
  projectId: z.string().uuid(),
  idempotencyKey: z.string().uuid(),
});

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const { client, user } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const { data: project, error: projectError } = await client
      .from("projects")
      .select("id,status")
      .eq("id", body.projectId)
      .single();
    if (projectError || !project)
      throw new Error("Проект не найден или недоступен");
    const { data: existing } = await client
      .from("render_jobs")
      .select("id,status")
      .eq("idempotency_key", body.idempotencyKey)
      .maybeSingle();
    if (existing)
      return NextResponse.json({
        job: existing,
        requestId: id,
        idempotentReplay: true,
      });
    await assertWithinCostLimits(client, body.projectId);
    const { data: job, error } = await client
      .from("render_jobs")
      .insert({
        owner_id: user.id,
        project_id: body.projectId,
        idempotency_key: body.idempotencyKey,
      })
      .select("id,status,progress,stage")
      .single();
    if (error) throw error;
    try {
      await enqueueRenderMessage({
        renderJobId: job.id,
        ownerId: user.id,
        projectId: body.projectId,
      });
    } catch (queueError) {
      await client
        .from("render_jobs")
        .update({
          status: "failed",
          stage: "queue",
          error_code: "QUEUE_ENQUEUE_FAILED",
          error_message:
            "Worker или очередь временно недоступны. Задачу можно повторить.",
          completed_at: new Date().toISOString(),
        })
        .eq("id", job.id);
      throw queueError;
    }
    await client
      .from("projects")
      .update({ status: "queued_for_render" })
      .eq("id", body.projectId);
    return NextResponse.json({ job, requestId: id }, { status: 202 });
  } catch (reason) {
    return apiError(reason, id);
  }
}
