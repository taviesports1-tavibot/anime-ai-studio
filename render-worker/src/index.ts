import { createHash, timingSafeEqual } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createClient } from "@supabase/supabase-js";
import { Job, Queue, UnrecoverableError, Worker } from "bullmq";
import { fileTypeFromBuffer } from "file-type";
import { Redis } from "ioredis";
import postgres from "postgres";
import { z } from "zod";
import { config } from "./config.js";
import { createExportZip } from "./export.js";
import {
  checkFfmpegHealth,
  createThumbnail,
  probeMedia,
  renderVertical,
} from "./ffmpeg.js";
import { logger } from "./logger.js";

const renderMessageSchema = z.object({
  renderJobId: z.string().uuid(),
  ownerId: z.string().uuid(),
  projectId: z.string().uuid(),
});

type RenderMessage = z.infer<typeof renderMessageSchema>;
type SceneRow = {
  id: string;
  duration_ms: number;
  asset: {
    id: string;
    storage_bucket: string;
    storage_path: string;
    mime_type: string;
  };
};
type MusicRow = {
  storage_bucket: string;
  storage_path: string;
  volume: number;
  fade_in_ms: number;
  fade_out_ms: number;
  ducking: boolean;
  loop: boolean;
  trim_start_ms: number;
};

const sql = postgres(config.DATABASE_URL, { max: 4, ssl: "require" });
const storage = createClient(
  config.SUPABASE_URL,
  config.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);
const redis = new Redis(config.QUEUE_REDIS_URL, {
  enableReadyCheck: true,
  maxRetriesPerRequest: null,
});
const queue = new Queue<RenderMessage>("anime-render-jobs", {
  connection: redis,
});

let activeJob = false;
let lastHeartbeat = new Date().toISOString();
let ffmpegHealthy = false;

const renderWorker = new Worker<RenderMessage>(
  "anime-render-jobs",
  async (job) => processJob(job),
  {
    connection: redis,
    concurrency: 1,
    lockDuration: 120_000,
    stalledInterval: 30_000,
    maxStalledCount: 2,
  },
);

renderWorker.on("error", (error) => {
  logger.error(
    { error: safeError(error), operation: "bullmq_worker" },
    "Queue worker error",
  );
});
renderWorker.on("failed", (job, error) => {
  logger.error(
    {
      jobId: job?.data.renderJobId,
      projectId: job?.data.projectId,
      operation: "bullmq_job",
      status: "failed",
      error: safeError(error),
    },
    "Queue job failed",
  );
});

const server = createServer((request, response) => {
  void handleHttp(request, response);
});

async function start() {
  await mkdir(config.TEMP_ROOT || tmpdir(), { recursive: true });
  try {
    await checkFfmpegHealth();
    ffmpegHealthy = true;
  } catch (error) {
    logger.error(
      { error: safeError(error), operation: "ffmpeg_health" },
      "FFmpeg unavailable",
    );
  }
  server.listen(config.WORKER_PORT, "0.0.0.0");
  logger.info(
    { operation: "worker_start", status: "ready" },
    "Render worker ready",
  );
}

async function handleHttp(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "worker.local"}`,
  );
  if (request.method === "GET" && url.pathname === "/health") {
    lastHeartbeat = new Date().toISOString();
    const [queueStatus, databaseStatus] = await Promise.all([
      redis
        .ping()
        .then(() => "ok" as const)
        .catch(() => "error" as const),
      sql`select 1`.then(() => "ok" as const).catch(() => "error" as const),
    ]);
    const status =
      queueStatus === "ok" && databaseStatus === "ok" && ffmpegHealthy
        ? "ok"
        : "degraded";
    json(response, status === "ok" ? 200 : 503, {
      status,
      service: "render-worker",
      queue: queueStatus,
      database: databaseStatus,
      ffmpeg: ffmpegHealthy ? "ok" : "error",
      active: activeJob,
      lastHeartbeat,
    });
    return;
  }
  if (request.method === "POST" && url.pathname === "/internal/enqueue") {
    if (!authorized(request.headers.authorization)) {
      json(response, 401, { error: "unauthorized" });
      return;
    }
    try {
      const message = renderMessageSchema.parse(await readJson(request));
      const [jobRow] = await sql<{ id: string }[]>`
        select id from public.render_jobs
        where id=${message.renderJobId}
          and owner_id=${message.ownerId}
          and project_id=${message.projectId}
          and status in ('queued','retrying')
      `;
      if (!jobRow) {
        json(response, 404, { error: "job_not_found" });
        return;
      }
      await queue.add("render", message, {
        jobId: message.renderJobId,
        attempts: 3,
        backoff: { type: "exponential", delay: 5_000 },
        removeOnComplete: { age: 86_400, count: 500 },
        removeOnFail: { age: 604_800, count: 1_000 },
      });
      json(response, 202, { accepted: true, jobId: message.renderJobId });
    } catch (error) {
      logger.error(
        { error: safeError(error), operation: "enqueue" },
        "Enqueue failed",
      );
      json(response, 400, { error: "invalid_job" });
    }
    return;
  }
  response.writeHead(404).end();
}

async function processJob(job: Job<RenderMessage>) {
  const { renderJobId, ownerId, projectId } = renderMessageSchema.parse(
    job.data,
  );
  activeJob = true;
  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(new Error("RENDER_TIMEOUT")),
    config.FFMPEG_TIMEOUT_MS,
  );
  let cancelTimer: NodeJS.Timeout | null = null;
  let workdir: string | null = null;
  try {
    const attempt = job.attemptsMade + 1;
    const [claimed] = await sql<
      { status: string; cancel_requested_at: Date | null }[]
    >`
      update public.render_jobs set status='processing', stage='preparing', locked_at=now(),
      locked_by=${config.WORKER_ID}, started_at=coalesce(started_at, now()), attempt=${attempt}
      where id=${renderJobId} and owner_id=${ownerId} and project_id=${projectId}
      and status in ('queued','retrying') returning status, cancel_requested_at
    `;
    if (!claimed) throw new Error("JOB_NOT_CLAIMED");
    cancelTimer = setInterval(
      () => void checkCancellation(renderJobId, controller),
      1_500,
    );
    workdir = await mkdtemp(
      join(config.TEMP_ROOT || tmpdir(), `${renderJobId}-`),
    );

    const scenes = await sql<SceneRow[]>`
      select s.id, s.duration_ms, json_build_object(
        'id', a.id, 'storage_bucket', a.storage_bucket, 'storage_path', a.storage_path, 'mime_type', a.mime_type
      ) as asset
      from public.scenes s
      join public.timelines t on t.id=s.timeline_id
      join public.media_assets a on a.id=s.asset_id and a.validation_status in ('pending','valid')
      join public.asset_licenses al on al.asset_id=a.id and al.rights_confirmed=true
      where t.project_id=${projectId}
        and t.owner_id=${ownerId}
        and s.owner_id=${ownerId}
        and a.owner_id=${ownerId}
        and al.owner_id=${ownerId}
      order by s.position
    `;
    if (!scenes.length) throw new Error("SCENES_REQUIRE_VALIDATED_ASSETS");
    const localScenes = [];
    for (const [index, scene] of scenes.entries()) {
      const bytes = await downloadPrivate(
        scene.asset.storage_bucket,
        scene.asset.storage_path,
        ownerId,
        projectId,
      );
      if (bytes.byteLength > 250 * 1024 * 1024)
        throw new Error("SCENE_SIZE_LIMIT");
      const detected = await fileTypeFromBuffer(bytes);
      const allowed =
        detected &&
        [
          "image/jpeg",
          "image/png",
          "image/webp",
          "video/mp4",
          "video/webm",
        ].includes(detected.mime);
      if (!detected || !allowed) throw new Error("UNSUPPORTED_SCENE_MEDIA");
      const path = join(workdir, `scene-${index}.${detected.ext}`);
      await writeFile(path, bytes, { flag: "wx" });
      const probe = await probeMedia(path, workdir);
      const videoStream = probe.streams.find(
        (stream) => stream.codec_type === "video",
      );
      if (!videoStream) throw new Error("SCENE_VIDEO_STREAM_MISSING");
      if ((videoStream.width ?? 0) > 3840 || (videoStream.height ?? 0) > 3840) {
        throw new Error("SCENE_RESOLUTION_LIMIT");
      }
      const mediaType = detected.mime.startsWith("video/")
        ? ("video" as const)
        : ("image" as const);
      if (
        mediaType === "video" &&
        (probe.durationSeconds <= 0 || probe.durationSeconds > 60)
      ) {
        throw new Error("SCENE_DURATION_LIMIT");
      }
      await sql`
        update public.media_assets
        set validation_status='valid',
            mime_type=${detected.mime},
            size_bytes=${bytes.byteLength},
            duration_seconds=${mediaType === "video" ? probe.durationSeconds : null},
            width=${videoStream.width ?? null},
            height=${videoStream.height ?? null},
            sha256=${createHash("sha256").update(bytes).digest("hex")}
        where id=${scene.asset.id} and owner_id=${ownerId}
      `;
      localScenes.push({
        path,
        durationSeconds: scene.duration_ms / 1000,
        mediaType,
      });
    }

    const [voice] = await sql<{ storage_path: string; mime_type: string }[]>`
      select storage_path, mime_type from public.voiceovers where project_id=${projectId}
      and owner_id=${ownerId} and status='completed' order by created_at desc limit 1
    `;
    let voicePath: string | undefined;
    if (voice) {
      const bytes = await downloadPrivate(
        "voiceovers",
        voice.storage_path,
        ownerId,
        projectId,
      );
      const detected = await fileTypeFromBuffer(bytes);
      if (!detected || !["audio/mpeg", "audio/wav"].includes(detected.mime))
        throw new Error("UNSUPPORTED_VOICE_MEDIA");
      voicePath = join(
        workdir,
        detected.mime === "audio/wav" ? "voice.wav" : "voice.mp3",
      );
      await writeFile(voicePath, bytes, { flag: "wx" });
      await probeMedia(voicePath, workdir);
    }

    const [music] = await sql<MusicRow[]>`
      select a.storage_bucket,a.storage_path,m.volume,m.fade_in_ms,m.fade_out_ms,
             m.ducking,m.loop,m.trim_start_ms
      from public.music_tracks m
      join public.media_assets a on a.id=m.asset_id and a.validation_status='valid'
      join public.asset_licenses al on al.asset_id=a.id and al.rights_confirmed=true
      where m.project_id=${projectId}
        and m.owner_id=${ownerId}
        and a.owner_id=${ownerId}
        and al.owner_id=${ownerId}
      order by m.created_at desc limit 1
    `;
    let musicInput:
      | {
          path: string;
          volume: number;
          fadeInSeconds: number;
          fadeOutSeconds: number;
          loop: boolean;
          trimStartSeconds: number;
          ducking: boolean;
        }
      | undefined;
    if (music) {
      const bytes = await downloadPrivate(
        music.storage_bucket,
        music.storage_path,
        ownerId,
        projectId,
      );
      const detected = await fileTypeFromBuffer(bytes);
      if (!detected || !["audio/mpeg", "audio/wav"].includes(detected.mime))
        throw new Error("UNSUPPORTED_MUSIC_MEDIA");
      const path = join(
        workdir,
        detected.mime === "audio/wav" ? "music.wav" : "music.mp3",
      );
      await writeFile(path, bytes, { flag: "wx" });
      await probeMedia(path, workdir);
      musicInput = {
        path,
        volume: Number(music.volume),
        fadeInSeconds: music.fade_in_ms / 1_000,
        fadeOutSeconds: music.fade_out_ms / 1_000,
        loop: music.loop,
        trimStartSeconds: music.trim_start_ms / 1_000,
        ducking: music.ducking,
      };
    }

    const [track] = await sql<{ id: string }[]>`
      select id from public.subtitle_tracks
      where project_id=${projectId} and owner_id=${ownerId}
      order by created_at desc limit 1
    `;
    const cues = track
      ? await sql<{ start_ms: number; end_ms: number; text: string }[]>`
          select start_ms,end_ms,text from public.subtitle_cues
          where track_id=${track.id} order by position
        `
      : [];
    const srt = toSrt(cues);
    const vtt = toVtt(cues);
    const subtitlesPath = join(workdir, "subtitles.srt");
    await writeFile(subtitlesPath, srt, { flag: "wx" });
    const outputPath = join(workdir, "video.mp4");
    await renderVertical(
      {
        scenes: localScenes,
        ...(voicePath ? { voiceoverPath: voicePath } : {}),
        ...(musicInput ? { music: musicInput } : {}),
        subtitlesPath,
        outputPath,
        tempRoot: workdir,
      },
      controller.signal,
      async (progress) => {
        await Promise.all([
          sql`update public.render_jobs set progress=${progress}, stage='rendering' where id=${renderJobId}`,
          job.updateProgress(progress),
        ]);
      },
    );
    const thumbnailPath = join(workdir, "thumbnail.jpg");
    await createThumbnail(outputPath, thumbnailPath, workdir);
    const renderStoragePath = `${ownerId}/${projectId}/${renderJobId}/video.mp4`;
    const thumbnailStoragePath = `${ownerId}/${projectId}/${renderJobId}/thumbnail.jpg`;
    await uploadPrivate(
      "renders",
      renderStoragePath,
      await readFile(outputPath),
      "video/mp4",
    );
    await uploadPrivate(
      "thumbnails",
      thumbnailStoragePath,
      await readFile(thumbnailPath),
      "image/jpeg",
    );
    const videoStat = await stat(outputPath);
    const durationSeconds = localScenes.reduce(
      (sum, scene) => sum + scene.durationSeconds,
      0,
    );
    const [render] = await sql<{ id: string }[]>`
      insert into public.renders(owner_id,project_id,render_job_id,storage_path,thumbnail_path,duration_seconds,size_bytes)
      values(${ownerId},${projectId},${renderJobId},${renderStoragePath},${thumbnailStoragePath},${durationSeconds},${videoStat.size})
      returning id
    `;
    if (!render) throw new Error("RENDER_RECORD_FAILED");
    const [script] = await sql<{ text: string }[]>`
      select text from public.scripts where project_id=${projectId} and owner_id=${ownerId} limit 1
    `;
    const [project] = await sql<{ title: string }[]>`
      select title from public.projects where id=${projectId} and owner_id=${ownerId}
    `;
    const licenses = await sql<Array<Record<string, unknown>>>`
      select al.license_type,al.source,al.author,al.source_url,al.rights_confirmed,ma.original_name
      from public.project_assets pa
      join public.media_assets ma on ma.id=pa.asset_id
      join public.asset_licenses al on al.asset_id=ma.id
      where pa.project_id=${projectId}
        and pa.owner_id=${ownerId}
        and ma.owner_id=${ownerId}
        and al.owner_id=${ownerId}
    `;
    const exportPath = join(workdir, "export.zip");
    await createExportZip({
      outputPath: exportPath,
      videoPath: outputPath,
      thumbnailPath,
      ...(voicePath ? { voiceoverPath: voicePath } : {}),
      script: script?.text ?? "",
      title: project?.title ?? "Anime AI Studio",
      description: "Оригинальный ролик, созданный в Anime AI Studio.",
      hashtags: [],
      subtitlesSrt: srt,
      subtitlesVtt: vtt,
      metadata: {
        width: 1080,
        height: 1920,
        fps: 30,
        videoCodec: "h264",
        audioCodec: voicePath || musicInput ? "aac" : null,
        durationSeconds,
      },
      sources: [],
      licenses,
    });
    const exportStoragePath = `${ownerId}/${projectId}/${renderJobId}/export.zip`;
    const exportBytes = await readFile(exportPath);
    await uploadPrivate(
      "exports",
      exportStoragePath,
      exportBytes,
      "application/zip",
    );
    await sql`
      insert into public.export_packages(owner_id,project_id,render_id,storage_path,status,size_bytes,expires_at)
      values(${ownerId},${projectId},${render.id},${exportStoragePath},'ready',${exportBytes.byteLength},now()+interval '7 days')
    `;
    await sql`update public.render_jobs set status='completed',progress=100,stage='completed',completed_at=now() where id=${renderJobId}`;
    await sql`update public.projects set status='ready' where id=${projectId}`;
    await sql`
      insert into public.notifications(owner_id,project_id,type,title,message)
      values(${ownerId},${projectId},'render_completed','Рендер завершён','Видео и ZIP-пакет готовы к просмотру и скачиванию.')
    `;
    logger.info(
      {
        jobId: renderJobId,
        projectId,
        userId: ownerId.slice(0, 8),
        operation: "render",
        durationMs: Date.now() - started,
        status: "completed",
      },
      "Render completed",
    );
  } catch (error) {
    const cancelled =
      controller.signal.aborted &&
      errorCode(controller.signal.reason).includes("CANCEL");
    const attempt = job.attemptsMade + 1;
    const maxAttempts = job.opts.attempts ?? 1;
    const retrying = !cancelled && isRetryable(error) && attempt < maxAttempts;
    const status = cancelled ? "cancelled" : retrying ? "retrying" : "failed";
    await sql`
      update public.render_jobs
      set status=${status},stage=${status},error_code=${errorCode(error)},error_message=${publicError(error)},
          completed_at=${retrying ? null : new Date()}
      where id=${renderJobId}
    `;
    if (!retrying) {
      await sql`
        update public.projects
        set status=${cancelled ? "cancelled" : "failed"},
            last_error_code=${errorCode(error)},last_error_message=${publicError(error)}
        where id=${projectId}
      `;
      await sql`
        insert into public.notifications(owner_id,project_id,type,title,message)
        values(${ownerId},${projectId},'render_failed','Рендер не завершён',${publicError(error)})
      `;
    }
    logger.error(
      {
        jobId: renderJobId,
        projectId,
        userId: ownerId.slice(0, 8),
        operation: "render",
        durationMs: Date.now() - started,
        status,
        error: safeError(error),
      },
      "Render failed",
    );
    if (retrying) throw error;
    if (!cancelled) throw new UnrecoverableError(errorCode(error));
  } finally {
    clearTimeout(timeout);
    if (cancelTimer) clearInterval(cancelTimer);
    if (workdir)
      await rm(workdir, { force: true, recursive: true }).catch(
        () => undefined,
      );
    activeJob = false;
  }
}

async function checkCancellation(jobId: string, controller: AbortController) {
  const [job] = await sql<{ cancel_requested_at: Date | null }[]>`
    select cancel_requested_at from public.render_jobs where id=${jobId}
  `;
  if (job?.cancel_requested_at && !controller.signal.aborted) {
    controller.abort(new Error("CANCELLED_BY_USER"));
  }
}

async function downloadPrivate(
  bucket: string,
  path: string,
  ownerId: string,
  projectId: string,
) {
  const allowedBuckets = new Set(["user-media", "voiceovers"]);
  if (
    !allowedBuckets.has(bucket) ||
    !path.startsWith(`${ownerId}/${projectId}/`)
  ) {
    throw new Error("UNSAFE_STORAGE_OBJECT");
  }
  const { data, error } = await storage.storage.from(bucket).download(path);
  if (error) throw error;
  return Buffer.from(await data.arrayBuffer());
}

async function uploadPrivate(
  bucket: string,
  path: string,
  bytes: Uint8Array,
  contentType: string,
) {
  if (!new Set(["renders", "thumbnails", "exports"]).has(bucket))
    throw new Error("UNSAFE_STORAGE_BUCKET");
  const { error } = await storage.storage
    .from(bucket)
    .upload(path, bytes, { contentType, upsert: false });
  if (error) throw error;
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += bytes.byteLength;
    if (total > 16_384) throw new Error("REQUEST_TOO_LARGE");
    chunks.push(bytes);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

function authorized(header: string | undefined): boolean {
  if (!header?.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(header.slice(7));
  const expected = Buffer.from(config.WORKER_SHARED_SECRET);
  return (
    supplied.length === expected.length && timingSafeEqual(supplied, expected)
  );
}

function json(
  response: ServerResponse,
  status: number,
  payload: Record<string, unknown>,
) {
  response.writeHead(status, {
    "cache-control": "no-store",
    "content-type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(payload));
}

function time(ms: number, vtt = false) {
  const total = Math.max(0, ms);
  const h = Math.floor(total / 3_600_000);
  const m = Math.floor((total % 3_600_000) / 60_000);
  const s = Math.floor((total % 60_000) / 1_000);
  const milli = total % 1_000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${vtt ? "." : ","}${String(milli).padStart(3, "0")}`;
}

function sanitizeSubtitleText(text: string) {
  return text
    .replaceAll(/\{[^}]*\}/gu, "")
    .replaceAll(/<[^>]*>/gu, "")
    .replaceAll(/\r?\n/gu, " ")
    .trim()
    .slice(0, 500);
}

function toSrt(
  cues: Array<{ start_ms: number; end_ms: number; text: string }>,
) {
  return cues
    .map(
      (cue, index) =>
        `${index + 1}\n${time(cue.start_ms)} --> ${time(cue.end_ms)}\n${sanitizeSubtitleText(cue.text)}\n`,
    )
    .join("\n");
}

function toVtt(
  cues: Array<{ start_ms: number; end_ms: number; text: string }>,
) {
  return `WEBVTT\n\n${cues.map((cue) => `${time(cue.start_ms, true)} --> ${time(cue.end_ms, true)}\n${sanitizeSubtitleText(cue.text)}\n`).join("\n")}`;
}

function safeError(error: unknown) {
  return error instanceof Error
    ? {
        name: error.name,
        message: redactSecrets(error.message).slice(0, 1_200),
      }
    : { name: "UnknownError" };
}

function redactSecrets(message: string) {
  let redacted = message.replace(
    /([a-z][a-z0-9+.-]*:\/\/[^:\s/]+:)[^@\s/]+@/giu,
    "$1[REDACTED]@",
  );
  for (const secret of [
    config.SUPABASE_SERVICE_ROLE_KEY,
    config.WORKER_SHARED_SECRET,
    config.DATABASE_URL,
    config.QUEUE_REDIS_URL,
  ]) {
    if (secret.length >= 8)
      redacted = redacted.replaceAll(secret, "[REDACTED]");
  }
  return redacted;
}

function errorCode(error: unknown) {
  const value =
    error instanceof Error
      ? (error.message.split(":")[0] ?? "UNKNOWN")
      : "UNKNOWN";
  return value
    .replace(/[^A-Z0-9_]/giu, "_")
    .toUpperCase()
    .slice(0, 80);
}

function isRetryable(error: unknown) {
  const code = errorCode(error);
  return ![
    "JOB_NOT_CLAIMED",
    "SCENES_REQUIRE_VALIDATED_ASSETS",
    "UNSUPPORTED_SCENE_MEDIA",
    "UNSUPPORTED_VOICE_MEDIA",
    "UNSUPPORTED_MUSIC_MEDIA",
    "SCENE_SIZE_LIMIT",
    "SCENE_DURATION_LIMIT",
    "SCENE_RESOLUTION_LIMIT",
    "UNSAFE_STORAGE_OBJECT",
    "UNSAFE_STORAGE_BUCKET",
    "UNSAFE_PATH",
  ].includes(code);
}

function publicError(error: unknown) {
  const code = errorCode(error);
  if (code === "SCENES_REQUIRE_VALIDATED_ASSETS") {
    return "Добавьте разрешённые и проверенные материалы ко всем сценам и повторите рендер.";
  }
  if (
    code === "SCENE_SIZE_LIMIT" ||
    code === "SCENE_DURATION_LIMIT" ||
    code === "SCENE_RESOLUTION_LIMIT"
  ) {
    return "Один из файлов превышает допустимый размер, длительность или разрешение.";
  }
  if (code.includes("TIMEOUT"))
    return "Рендер превысил допустимое время. Можно повторить задачу.";
  if (code.includes("CANCEL"))
    return "Рендер отменён пользователем. Деньги за незавершённые этапы не списываются.";
  return "Рендер завершился ошибкой. Можно безопасно повторить задачу.";
}

async function shutdown(signal: string) {
  logger.info(
    { operation: "worker_shutdown", status: signal },
    "Stopping render worker",
  );
  server.close();
  await renderWorker.close();
  await queue.close();
  await redis.quit();
  await sql.end({ timeout: 5 });
}

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));

void start();
