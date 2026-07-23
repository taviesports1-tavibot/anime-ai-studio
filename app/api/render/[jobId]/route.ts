import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { apiError, requestId } from "@/lib/http/api";

const paramsSchema = z.object({ jobId: z.string().uuid() });

export async function GET(
  request: Request,
  context: { params: Promise<{ jobId: string }> },
) {
  const id = requestId(request);
  try {
    const { client } = await requireUser();
    const { jobId } = paramsSchema.parse(await context.params);
    const { data, error } = await client
      .from("render_jobs")
      .select(
        "id,project_id,status,progress,stage,attempt,error_code,error_message,created_at,updated_at",
      )
      .eq("id", jobId)
      .single();
    if (error) throw error;
    return NextResponse.json({ job: data, requestId: id });
  } catch (reason) {
    return apiError(reason, id);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ jobId: string }> },
) {
  const id = requestId(request);
  try {
    const { client } = await requireUser();
    const { jobId } = paramsSchema.parse(await context.params);
    const { data, error } = await client
      .from("render_jobs")
      .update({ cancel_requested_at: new Date().toISOString() })
      .eq("id", jobId)
      .in("status", ["queued", "processing", "retrying"])
      .select("id,status,cancel_requested_at")
      .single();
    if (error) throw error;
    return NextResponse.json({ job: data, requestId: id });
  } catch (reason) {
    return apiError(reason, id);
  }
}
