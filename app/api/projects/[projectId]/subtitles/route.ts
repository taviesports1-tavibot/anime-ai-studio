import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { apiError, requestId } from "@/lib/http/api";

const paramsSchema = z.object({ projectId: z.string().uuid() });
const cueSchema = z
  .object({
    text: z.string().trim().min(1).max(500),
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().positive(),
  })
  .refine(
    (cue) => cue.endMs > cue.startMs,
    "Конец субтитра должен быть позже начала",
  );
const bodySchema = z.object({
  mode: z.enum(["lines", "words", "karaoke"]),
  cues: z.array(cueSchema).min(1).max(500),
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
    const { data: project } = await client
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .single();
    if (!project) throw new Error("Проект не найден или недоступен");
    const { data: existing } = await client
      .from("subtitle_tracks")
      .select("id")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const trackId = existing?.id ?? crypto.randomUUID();
    if (existing) {
      const { error } = await client
        .from("subtitle_tracks")
        .update({ mode: body.mode })
        .eq("id", trackId);
      if (error) throw error;
      const { error: deleteError } = await client
        .from("subtitle_cues")
        .delete()
        .eq("track_id", trackId);
      if (deleteError) throw deleteError;
    } else {
      const { error } = await client.from("subtitle_tracks").insert({
        id: trackId,
        owner_id: user.id,
        project_id: projectId,
        mode: body.mode,
        language: "ru",
        style: {
          font: "DejaVu Sans",
          position: "lower_center",
          safeAreaBottom: 260,
          outline: 2,
        },
      });
      if (error) throw error;
    }
    const { error: cuesError } = await client.from("subtitle_cues").insert(
      body.cues.map((cue, position) => ({
        owner_id: user.id,
        track_id: trackId,
        position,
        start_ms: cue.startMs,
        end_ms: cue.endMs,
        text: cue.text,
      })),
    );
    if (cuesError) throw cuesError;
    await client
      .from("projects")
      .update({ status: "draft", current_step: 8 })
      .eq("id", projectId);
    return NextResponse.json({
      track: { id: trackId, mode: body.mode },
      requestId: id,
    });
  } catch (reason) {
    return apiError(reason, id);
  }
}
