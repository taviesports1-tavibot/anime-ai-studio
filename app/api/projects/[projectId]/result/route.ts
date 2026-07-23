import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { apiError, requestId } from "@/lib/http/api";

const paramsSchema = z.object({ projectId: z.string().uuid() });

export async function GET(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const id = requestId(request);
  try {
    const { client } = await requireUser();
    const { projectId } = paramsSchema.parse(await context.params);
    const { data: render } = await client
      .from("renders")
      .select(
        "id,storage_path,thumbnail_path,width,height,fps,video_codec,audio_codec,duration_seconds,size_bytes,created_at",
      )
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!render) throw new Error("Готовый рендер ещё не найден");
    const { data: exportPackage } = await client
      .from("export_packages")
      .select("storage_path,expires_at,size_bytes")
      .eq("render_id", render.id)
      .eq("status", "ready")
      .maybeSingle();
    const [video, thumbnail, archive] = await Promise.all([
      client.storage.from("renders").createSignedUrl(render.storage_path, 600, {
        download: "video.mp4",
      }),
      render.thumbnail_path
        ? client.storage
            .from("thumbnails")
            .createSignedUrl(render.thumbnail_path, 600)
        : Promise.resolve({ data: null, error: null }),
      exportPackage
        ? client.storage
            .from("exports")
            .createSignedUrl(exportPackage.storage_path, 600, {
              download: "anime-ai-studio-export.zip",
            })
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (video.error || !video.data)
      throw video.error ?? new Error("Не удалось открыть видео");
    return NextResponse.json({
      render: {
        id: render.id,
        videoUrl: video.data.signedUrl,
        thumbnailUrl: thumbnail.data?.signedUrl ?? null,
        exportUrl: archive.data?.signedUrl ?? null,
        width: render.width,
        height: render.height,
        fps: Number(render.fps),
        videoCodec: render.video_codec,
        audioCodec: render.audio_codec,
        durationSeconds: Number(render.duration_seconds),
        sizeBytes: render.size_bytes,
        createdAt: render.created_at,
      },
      requestId: id,
    });
  } catch (reason) {
    return apiError(reason, id);
  }
}
