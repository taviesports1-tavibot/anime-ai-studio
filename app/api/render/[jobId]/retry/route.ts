import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { apiError, requestId } from "@/lib/http/api";
import { enqueueRenderMessage } from "@/lib/queue/worker";

export async function POST(
  request: Request,
  context: { params: Promise<{ jobId: string }> },
) {
  const id = requestId(request);
  try {
    const { client, user } = await requireUser();
    const { jobId } = z
      .object({ jobId: z.string().uuid() })
      .parse(await context.params);
    const { data: failed } = await client
      .from("render_jobs")
      .select("id,project_id,attempt,max_attempts")
      .eq("id", jobId)
      .in("status", ["failed", "cancelled"])
      .single();
    if (!failed)
      throw new Error(
        "Повтор доступен только для неудачной или отменённой задачи",
      );
    if (failed.attempt >= failed.max_attempts)
      throw new Error("Лимит повторных попыток исчерпан");
    const newKey = crypto.randomUUID();
    const { data: job, error } = await client
      .from("render_jobs")
      .insert({
        owner_id: user.id,
        project_id: failed.project_id,
        idempotency_key: newKey,
        status: "retrying",
        attempt: failed.attempt + 1,
      })
      .select("id,status,project_id")
      .single();
    if (error) throw error;
    try {
      await enqueueRenderMessage({
        renderJobId: job.id,
        ownerId: user.id,
        projectId: job.project_id,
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
    return NextResponse.json({ job, requestId: id }, { status: 202 });
  } catch (reason) {
    return apiError(reason, id);
  }
}
