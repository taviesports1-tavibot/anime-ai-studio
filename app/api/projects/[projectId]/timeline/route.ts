import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { apiError, requestId } from "@/lib/http/api";

const paramsSchema = z.object({ projectId: z.string().uuid() });
const sceneSchema = z.object({
  assetId: z.string().uuid(),
  narration: z.string().trim().min(1).max(4_000),
  durationMs: z.number().int().min(500).max(90_000),
});
const bodySchema = z.object({
  scenes: z.array(sceneSchema).min(1).max(60),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const id = requestId(request);
  try {
    const { client, user } = await requireUser();
    const { projectId } = paramsSchema.parse(await context.params);
    const body = bodySchema.parse(await request.json());
    const assetIds = [...new Set(body.scenes.map((scene) => scene.assetId))];
    const { data: project } = await client
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .single();
    if (!project) throw new Error("Проект не найден или недоступен");
    const { data: projectAssets } = await client
      .from("project_assets")
      .select("asset_id")
      .eq("project_id", projectId)
      .in("asset_id", assetIds);
    if (projectAssets?.length !== assetIds.length) {
      throw new Error("Один из материалов не принадлежит этому проекту");
    }
    const durationMs = body.scenes.reduce(
      (sum, scene) => sum + scene.durationMs,
      0,
    );
    const { data: timeline, error: timelineError } = await client
      .from("timelines")
      .upsert(
        {
          owner_id: user.id,
          project_id: projectId,
          duration_seconds: durationMs / 1_000,
          settings: { resolution: "1080x1920", fps: 30 },
        },
        { onConflict: "project_id" },
      )
      .select("id")
      .single();
    if (timelineError || !timeline) {
      throw timelineError ?? new Error("Не удалось сохранить таймлайн");
    }
    const { error: deleteError } = await client
      .from("scenes")
      .delete()
      .eq("timeline_id", timeline.id);
    if (deleteError) throw deleteError;
    let startMs = 0;
    const rows = body.scenes.map((scene, position) => {
      const row = {
        owner_id: user.id,
        timeline_id: timeline.id,
        asset_id: scene.assetId,
        position,
        narration: scene.narration,
        start_ms: startMs,
        duration_ms: scene.durationMs,
        effect: "zoom",
        transition: position === 0 ? "cut" : "fade",
        text_position: "lower_center",
      };
      startMs += scene.durationMs;
      return row;
    });
    const { data: scenes, error: scenesError } = await client
      .from("scenes")
      .insert(rows)
      .select("id,position,narration,start_ms,duration_ms,asset_id");
    if (scenesError) throw scenesError;
    await client
      .from("projects")
      .update({
        status: "generating_subtitles",
        current_step: 7,
      })
      .eq("id", projectId);
    return NextResponse.json({
      timeline: { id: timeline.id, durationMs },
      scenes,
      requestId: id,
    });
  } catch (reason) {
    return apiError(reason, id);
  }
}
