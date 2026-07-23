import { createServer } from "node:http";
import { mkdtemp, writeFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { fileTypeFromBuffer } from "file-type";
import { config } from "./config.js";
import { createExportZip } from "./export.js";
import { createThumbnail, probeMedia, renderVertical } from "./ffmpeg.js";
import { logger } from "./logger.js";

type QueueMessage = { msg_id: number; message: { renderJobId: string; ownerId: string; projectId: string } };
type SceneRow = { id: string; duration_ms: number; asset: { storage_bucket: string; storage_path: string; mime_type: string } | null };

const sql = postgres(config.DATABASE_URL, { max: 4, ssl: "require" });
const storage = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
let activeJobId: string | null = null;
let lastHeartbeat = new Date().toISOString();

createServer((request, response) => {
  if (request.url !== "/health") { response.writeHead(404).end(); return; }
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ status: "ok", service: "render-worker", workerId: config.WORKER_ID, activeJobId, lastHeartbeat }));
}).listen(config.WORKER_PORT, "0.0.0.0");

async function loop() {
  for (;;) {
    lastHeartbeat = new Date().toISOString();
    try {
      const messages = await sql<QueueMessage[]>`select msg_id, message from pgmq.read('render_jobs', 120, 1)`;
      const message = messages[0];
      if (!message) { await delay(config.POLL_INTERVAL_MS); continue; }
      await processJob(message);
      await sql`select pgmq.archive('render_jobs', ${message.msg_id})`;
    } catch (error) {
      logger.error({ error: safeError(error), operation: "worker_loop" }, "Worker loop failed");
      await delay(Math.min(config.POLL_INTERVAL_MS * 3, 10_000));
    }
  }
}

async function processJob(queue: QueueMessage) {
  const { renderJobId, ownerId, projectId } = queue.message;
  activeJobId = renderJobId;
  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error("RENDER_TIMEOUT")), config.FFMPEG_TIMEOUT_MS);
  let cancelTimer: NodeJS.Timeout | null = null;
  try {
    const [job] = await sql<{ status: string; cancel_requested_at: Date | null }[]>`
      update public.render_jobs set status='processing', stage='preparing', locked_at=now(),
      locked_by=${config.WORKER_ID}, started_at=coalesce(started_at, now()), attempt=attempt+1
      where id=${renderJobId} and owner_id=${ownerId} and project_id=${projectId}
      and status in ('queued','retrying') returning status, cancel_requested_at`;
    if (!job) throw new Error("JOB_NOT_CLAIMED");
    cancelTimer = setInterval(() => void checkCancellation(renderJobId, controller), 1500);
    const workdir = await mkdtemp(join(config.TEMP_ROOT || tmpdir(), `${renderJobId}-`));

    const scenes = await sql<SceneRow[]>`
      select s.id, s.duration_ms, json_build_object(
        'storage_bucket', a.storage_bucket, 'storage_path', a.storage_path, 'mime_type', a.mime_type
      ) as asset
      from public.scenes s
      join public.timelines t on t.id=s.timeline_id
      left join public.media_assets a on a.id=s.asset_id
      where t.project_id=${projectId} and s.owner_id=${ownerId}
      order by s.position`;
    if (!scenes.length || scenes.some((scene) => !scene.asset)) throw new Error("SCENES_REQUIRE_VALIDATED_ASSETS");
    const localScenes = [];
    for (const [index, scene] of scenes.entries()) {
      if (!scene.asset) throw new Error("MISSING_ASSET");
      const bytes = await downloadPrivate(scene.asset.storage_bucket, scene.asset.storage_path);
      const detected = await fileTypeFromBuffer(bytes);
      if (!detected || !["image/jpeg", "image/png", "image/webp"].includes(detected.mime)) throw new Error("UNSUPPORTED_SCENE_MEDIA");
      const path = join(workdir, `scene-${index}.${detected.ext}`);
      await writeFile(path, bytes, { flag: "wx" });
      await probeMedia(path, workdir);
      localScenes.push({ path, durationSeconds: scene.duration_ms / 1000 });
    }
    const [voice] = await sql<{ storage_path: string; mime_type: string }[]>`
      select storage_path, mime_type from public.voiceovers where project_id=${projectId}
      and owner_id=${ownerId} and status='completed' order by created_at desc limit 1`;
    let voicePath: string | undefined;
    if (voice) {
      const bytes = await downloadPrivate("voiceovers", voice.storage_path);
      voicePath = join(workdir, voice.mime_type === "audio/wav" ? "voice.wav" : "voice.mp3");
      await writeFile(voicePath, bytes, { flag: "wx" });
      await probeMedia(voicePath, workdir);
    }
    const [track] = await sql<{ id: string }[]>`select id from public.subtitle_tracks where project_id=${projectId} and owner_id=${ownerId} order by created_at desc limit 1`;
    const cues = track ? await sql<{ start_ms: number; end_ms: number; text: string }[]>`select start_ms,end_ms,text from public.subtitle_cues where track_id=${track.id} order by position` : [];
    const srt = toSrt(cues);
    const vtt = toVtt(cues);
    const subtitlesPath = join(workdir, "subtitles.srt");
    await writeFile(subtitlesPath, srt, { flag: "wx" });
    const outputPath = join(workdir, "video.mp4");
    await renderVertical({ scenes: localScenes, ...(voicePath ? { voiceoverPath: voicePath } : {}), subtitlesPath, outputPath, tempRoot: workdir }, controller.signal, async (progress) => {
      await sql`update public.render_jobs set progress=${progress}, stage='rendering' where id=${renderJobId}`;
    });
    const thumbnailPath = join(workdir, "thumbnail.jpg");
    await createThumbnail(outputPath, thumbnailPath, workdir);
    const renderStoragePath = `${ownerId}/${projectId}/${renderJobId}/video.mp4`;
    const thumbnailStoragePath = `${ownerId}/${projectId}/${renderJobId}/thumbnail.jpg`;
    await uploadPrivate("renders", renderStoragePath, await import("node:fs/promises").then((fs) => fs.readFile(outputPath)), "video/mp4");
    await uploadPrivate("thumbnails", thumbnailStoragePath, await import("node:fs/promises").then((fs) => fs.readFile(thumbnailPath)), "image/jpeg");
    const videoStat = await stat(outputPath);
    const durationSeconds = localScenes.reduce((sum, scene) => sum + scene.durationSeconds, 0);
    const [render] = await sql<{ id: string }[]>`
      insert into public.renders(owner_id,project_id,render_job_id,storage_path,thumbnail_path,duration_seconds,size_bytes)
      values(${ownerId},${projectId},${renderJobId},${renderStoragePath},${thumbnailStoragePath},${durationSeconds},${videoStat.size})
      returning id`;
    if (!render) throw new Error("RENDER_RECORD_FAILED");
    const [script] = await sql<{ text: string }[]>`select text from public.scripts where project_id=${projectId} limit 1`;
    const [project] = await sql<{ title: string }[]>`select title from public.projects where id=${projectId}`;
    const licenses = await sql<Array<Record<string, unknown>>>`
      select al.license_type,al.source,al.author,al.source_url,al.rights_confirmed,ma.original_name
      from public.project_assets pa join public.media_assets ma on ma.id=pa.asset_id join public.asset_licenses al on al.asset_id=ma.id
      where pa.project_id=${projectId}`;
    const exportPath = join(workdir, "export.zip");
    await createExportZip({
      outputPath: exportPath, videoPath: outputPath, thumbnailPath,
      ...(voicePath ? { voiceoverPath: voicePath } : {}),
      script: script?.text ?? "", title: project?.title ?? "Anime AI Studio",
      description: "Оригинальный ролик, созданный в Anime AI Studio.", hashtags: [],
      subtitlesSrt: srt, subtitlesVtt: vtt,
      metadata: { width: 1080, height: 1920, fps: 30, videoCodec: "h264", audioCodec: voicePath ? "aac" : null, durationSeconds },
      sources: [], licenses,
    });
    const exportStoragePath = `${ownerId}/${projectId}/${renderJobId}/export.zip`;
    const exportBytes = await import("node:fs/promises").then((fs) => fs.readFile(exportPath));
    await uploadPrivate("exports", exportStoragePath, exportBytes, "application/zip");
    await sql`insert into public.export_packages(owner_id,project_id,render_id,storage_path,status,size_bytes,expires_at) values(${ownerId},${projectId},${render.id},${exportStoragePath},'ready',${exportBytes.byteLength},now()+interval '7 days')`;
    await sql`update public.render_jobs set status='completed',progress=100,stage='completed',completed_at=now() where id=${renderJobId}`;
    await sql`update public.projects set status='ready' where id=${projectId}`;
    await sql`insert into public.notifications(owner_id,project_id,type,title,message) values(${ownerId},${projectId},'render_completed','Рендер завершён','Видео и ZIP-пакет готовы к просмотру и скачиванию.')`;
    logger.info({ jobId: renderJobId, projectId, userId: ownerId.slice(0, 8), operation: "render", durationMs: Date.now() - started, status: "completed" }, "Render completed");
  } catch (error) {
    const cancelled = controller.signal.aborted;
    await sql`update public.render_jobs set status=${cancelled ? "cancelled" : "failed"},stage=${cancelled ? "cancelled" : "failed"},error_code=${errorCode(error)},error_message=${publicError(error)},completed_at=now() where id=${renderJobId}`;
    await sql`update public.projects set status=${cancelled ? "cancelled" : "failed"},last_error_code=${errorCode(error)},last_error_message=${publicError(error)} where id=${projectId}`;
    await sql`insert into public.notifications(owner_id,project_id,type,title,message) values(${ownerId},${projectId},'render_failed','Рендер не завершён',${publicError(error)})`;
    logger.error({ jobId: renderJobId, projectId, userId: ownerId.slice(0, 8), operation: "render", durationMs: Date.now() - started, status: cancelled ? "cancelled" : "failed", error: safeError(error) }, "Render failed");
  } finally {
    clearTimeout(timeout);
    if (cancelTimer) clearInterval(cancelTimer);
    activeJobId = null;
  }
}

async function checkCancellation(jobId: string, controller: AbortController) {
  const [job] = await sql<{ cancel_requested_at: Date | null }[]>`select cancel_requested_at from public.render_jobs where id=${jobId}`;
  if (job?.cancel_requested_at && !controller.signal.aborted) controller.abort(new Error("CANCELLED_BY_USER"));
}
async function downloadPrivate(bucket: string, path: string) {
  const { data, error } = await storage.storage.from(bucket).download(path);
  if (error) throw error;
  return Buffer.from(await data.arrayBuffer());
}
async function uploadPrivate(bucket: string, path: string, bytes: Uint8Array, contentType: string) {
  const { error } = await storage.storage.from(bucket).upload(path, bytes, { contentType, upsert: false });
  if (error) throw error;
}
function delay(ms: number) { return new Promise((resolvePromise) => setTimeout(resolvePromise, ms)); }
function time(ms: number, vtt = false) { const total = Math.max(0, ms); const h = Math.floor(total / 3600000); const m = Math.floor(total % 3600000 / 60000); const s = Math.floor(total % 60000 / 1000); const milli = total % 1000; return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}${vtt ? "." : ","}${String(milli).padStart(3,"0")}`; }
function toSrt(cues: Array<{ start_ms: number; end_ms: number; text: string }>) { return cues.map((cue,index) => `${index+1}\n${time(cue.start_ms)} --> ${time(cue.end_ms)}\n${cue.text}\n`).join("\n"); }
function toVtt(cues: Array<{ start_ms: number; end_ms: number; text: string }>) { return `WEBVTT\n\n${cues.map((cue) => `${time(cue.start_ms,true)} --> ${time(cue.end_ms,true)}\n${cue.text}\n`).join("\n")}`; }
function safeError(error: unknown) { return error instanceof Error ? { name: error.name, message: error.message.slice(0, 1200) } : { name: "UnknownError" }; }
function errorCode(error: unknown) { const value = error instanceof Error ? (error.message.split(":")[0] ?? "UNKNOWN") : "UNKNOWN"; return value.replace(/[^A-Z0-9_]/giu, "_").toUpperCase().slice(0, 80); }
function publicError(error: unknown) { const code = errorCode(error); if (code === "SCENES_REQUIRE_VALIDATED_ASSETS") return "Добавьте разрешённые материалы ко всем сценам и повторите рендер."; if (code.includes("TIMEOUT")) return "Рендер превысил допустимое время. Можно повторить задачу."; if (code.includes("CANCEL")) return "Рендер отменён пользователем. Деньги за незавершённые этапы не списываются."; return "Рендер завершился ошибкой. Можно безопасно повторить задачу."; }

void loop();
