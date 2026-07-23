import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { apiError, requestId } from "@/lib/http/api";
import { createAdminClient } from "@/lib/supabase/admin";

const paramsSchema = z.object({ projectId: z.string().uuid() });

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const id = requestId(request);
  try {
    const { client, user } = await requireUser();
    const { projectId } = paramsSchema.parse(await context.params);
    const { data: render } = await client
      .from("renders")
      .select("id")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!render)
      throw new Error("Сначала дождитесь готового рендера и просмотрите его");
    const confirmedAt = new Date().toISOString();
    const { data: project, error } = await client
      .from("projects")
      .update({ confirmed_ready_at: confirmedAt })
      .eq("id", projectId)
      .eq("status", "ready")
      .select("id,confirmed_ready_at")
      .single();
    if (error || !project) {
      throw error ?? new Error("Не удалось подтвердить готовность проекта");
    }
    const { error: auditError } = await createAdminClient()
      .from("audit_logs")
      .insert({
        owner_id: user.id,
        actor_id: user.id,
        action: "project.confirm_ready",
        resource_type: "project",
        resource_id: projectId,
        request_id: id,
        metadata: { renderId: render.id },
      });
    if (auditError) {
      await client
        .from("projects")
        .update({ confirmed_ready_at: null })
        .eq("id", projectId);
      throw auditError;
    }
    return NextResponse.json({ project, requestId: id });
  } catch (reason) {
    return apiError(reason, id);
  }
}
