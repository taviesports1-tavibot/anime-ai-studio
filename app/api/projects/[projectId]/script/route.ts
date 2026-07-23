import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { apiError, requestId } from "@/lib/http/api";

const paramsSchema = z.object({ projectId: z.string().uuid() });
const bodySchema = z.object({
  text: z.string().trim().min(1).max(20_000),
  idempotencyKey: z.string().uuid(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const id = requestId(request);
  try {
    const { client, user } = await requireUser();
    const { projectId } = paramsSchema.parse(await context.params);
    const body = bodySchema.parse(await request.json());
    const { data: replay } = await client
      .from("script_versions")
      .select("id,version,text")
      .eq("idempotency_key", body.idempotencyKey)
      .maybeSingle();
    if (replay) {
      return NextResponse.json({
        version: replay,
        requestId: id,
        idempotentReplay: true,
      });
    }
    const { data: script } = await client
      .from("scripts")
      .select("id,current_version")
      .eq("project_id", projectId)
      .single();
    if (!script) throw new Error("Сценарий не найден или недоступен");
    const nextVersion = script.current_version + 1;
    const { data: version, error: versionError } = await client
      .from("script_versions")
      .insert({
        owner_id: user.id,
        script_id: script.id,
        version: nextVersion,
        text: body.text,
        change_reason: "manual_edit",
        idempotency_key: body.idempotencyKey,
      })
      .select("id,version,text")
      .single();
    if (versionError || !version) {
      throw versionError ?? new Error("Не удалось сохранить версию сценария");
    }
    const { data: updated, error: updateError } = await client
      .from("scripts")
      .update({ text: body.text, current_version: nextVersion })
      .eq("id", script.id)
      .eq("current_version", script.current_version)
      .select("id")
      .maybeSingle();
    if (updateError || !updated) {
      await client.from("script_versions").delete().eq("id", version.id);
      throw (
        updateError ??
        new Error("Сценарий уже изменён в другой вкладке. Обновите страницу.")
      );
    }
    return NextResponse.json({ version, requestId: id });
  } catch (reason) {
    return apiError(reason, id);
  }
}
