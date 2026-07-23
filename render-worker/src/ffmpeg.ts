import { spawn } from "node:child_process";
import { realpath } from "node:fs/promises";
import { basename, resolve, sep } from "node:path";

export type SceneInput = {
  path: string;
  durationSeconds: number;
  mediaType?: "image" | "video";
};
export type MusicInput = {
  path: string;
  volume: number;
  fadeInSeconds: number;
  fadeOutSeconds: number;
  loop: boolean;
  trimStartSeconds: number;
  ducking: boolean;
};
export type RenderInput = {
  scenes: SceneInput[];
  voiceoverPath?: string;
  music?: MusicInput;
  subtitlesPath?: string;
  outputPath: string;
  tempRoot: string;
};

export async function assertPrivatePath(path: string, root: string) {
  const [real, realRoot] = await Promise.all([realpath(path), realpath(root)]);
  if (real !== realRoot && !real.startsWith(`${realRoot}${sep}`))
    throw new Error("UNSAFE_PATH");
  if (!/^[a-zA-Z0-9._-]+$/u.test(basename(real)))
    throw new Error("UNSAFE_FILENAME");
  return real;
}

export async function probeMedia(path: string, root: string) {
  const safe = await assertPrivatePath(path, root);
  const output = await run(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration:stream=codec_type,width,height",
      "-of",
      "json",
      safe,
    ],
    30_000,
  );
  const parsed = JSON.parse(output.stdout) as {
    format?: { duration?: string };
    streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
  };
  return {
    durationSeconds: Number(parsed.format?.duration ?? 0),
    streams: parsed.streams ?? [],
  };
}

export async function renderVertical(
  input: RenderInput,
  signal: AbortSignal,
  onProgress: (percent: number) => Promise<void>,
) {
  if (input.scenes.length === 0) throw new Error("NO_SCENES");
  const scenes = await Promise.all(
    input.scenes.map(async (scene) => ({
      ...scene,
      path: await assertPrivatePath(scene.path, input.tempRoot),
    })),
  );
  const outputPath = resolve(input.outputPath);
  if (!outputPath.startsWith(`${resolve(input.tempRoot)}${sep}`))
    throw new Error("UNSAFE_OUTPUT_PATH");

  const args: string[] = ["-hide_banner", "-y"];
  scenes.forEach((scene) => {
    if (scene.mediaType === "video") args.push("-stream_loop", "-1");
    else args.push("-loop", "1");
    args.push("-t", scene.durationSeconds.toFixed(3), "-i", scene.path);
  });
  let audioIndex: number | null = null;
  if (input.voiceoverPath) {
    args.push(
      "-i",
      await assertPrivatePath(input.voiceoverPath, input.tempRoot),
    );
    audioIndex = scenes.length;
  }
  let musicIndex: number | null = null;
  if (input.music) {
    if (input.music.loop) args.push("-stream_loop", "-1");
    if (input.music.trimStartSeconds > 0)
      args.push("-ss", input.music.trimStartSeconds.toFixed(3));
    args.push("-i", await assertPrivatePath(input.music.path, input.tempRoot));
    musicIndex = scenes.length + (audioIndex === null ? 0 : 1);
  }
  const filters = scenes.map(
    (scene, index) =>
      `[${index}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p,trim=duration=${scene.durationSeconds.toFixed(3)},setpts=PTS-STARTPTS[v${index}]`,
  );
  filters.push(
    `${scenes.map((_, index) => `[v${index}]`).join("")}concat=n=${scenes.length}:v=1:a=0[vcat]`,
  );
  let videoLabel = "vcat";
  if (input.subtitlesPath) {
    const subtitle = await assertPrivatePath(
      input.subtitlesPath,
      input.tempRoot,
    );
    filters.push(
      `[vcat]subtitles=filename='${subtitle.replaceAll("\\", "\\\\").replaceAll(":", "\\:").replaceAll("'", "\\'")}':force_style='FontName=DejaVu Sans,FontSize=20,Outline=2,Shadow=1,Alignment=2,MarginV=260'[vsub]`,
    );
    videoLabel = "vsub";
  }
  args.push("-filter_complex", filters.join(";"), "-map", `[${videoLabel}]`);
  const totalSeconds = scenes.reduce(
    (sum, scene) => sum + scene.durationSeconds,
    0,
  );
  if (audioIndex !== null || musicIndex !== null) {
    if (audioIndex !== null && musicIndex !== null && input.music) {
      const fadeOutStart = Math.max(
        0,
        totalSeconds - input.music.fadeOutSeconds,
      );
      filters.push(
        `[${musicIndex}:a]volume=${input.music.volume.toFixed(3)},afade=t=in:st=0:d=${input.music.fadeInSeconds.toFixed(3)},afade=t=out:st=${fadeOutStart.toFixed(3)}:d=${input.music.fadeOutSeconds.toFixed(3)}[music]`,
      );
      if (input.music.ducking) {
        filters.push(
          `[music][${audioIndex}:a]sidechaincompress=threshold=0.04:ratio=8:attack=20:release=450[ducked]`,
        );
        filters.push(
          `[${audioIndex}:a][ducked]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-16:TP=-1.5:LRA=11[aout]`,
        );
      } else {
        filters.push(
          `[${audioIndex}:a][music]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-16:TP=-1.5:LRA=11[aout]`,
        );
      }
    } else if (audioIndex !== null) {
      filters.push(`[${audioIndex}:a]loudnorm=I=-16:TP=-1.5:LRA=11[aout]`);
    } else if (musicIndex !== null && input.music) {
      const fadeOutStart = Math.max(
        0,
        totalSeconds - input.music.fadeOutSeconds,
      );
      filters.push(
        `[${musicIndex}:a]volume=${input.music.volume.toFixed(3)},afade=t=in:st=0:d=${input.music.fadeInSeconds.toFixed(3)},afade=t=out:st=${fadeOutStart.toFixed(3)}:d=${input.music.fadeOutSeconds.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11[aout]`,
      );
    }
    const filterIndex = args.indexOf("-filter_complex");
    args[filterIndex + 1] = filters.join(";");
    args.push("-map", "[aout]", "-c:a", "aac", "-b:a", "192k", "-shortest");
  } else {
    args.push("-an");
  }
  args.push(
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "20",
    "-profile:v",
    "high",
    "-level",
    "4.1",
    "-pix_fmt",
    "yuv420p",
    "-r",
    "30",
    "-movflags",
    "+faststart",
    "-progress",
    "pipe:1",
    "-nostats",
    outputPath,
  );

  const totalMs = scenes.reduce(
    (sum, scene) => sum + scene.durationSeconds * 1000,
    0,
  );
  await runFfmpeg(args, signal, async (line) => {
    const match = line.match(/^out_time_ms=(\d+)$/u);
    if (match?.[1])
      await onProgress(
        Math.min(99, Math.round((Number(match[1]) / 1000 / totalMs) * 100)),
      );
  });
  await onProgress(100);
}

export async function checkFfmpegHealth() {
  await Promise.all([
    run("ffmpeg", ["-version"], 5_000),
    run("ffprobe", ["-version"], 5_000),
  ]);
}

export async function createThumbnail(
  videoPath: string,
  outputPath: string,
  root: string,
) {
  const video = await assertPrivatePath(videoPath, root);
  await run(
    "ffmpeg",
    [
      "-hide_banner",
      "-y",
      "-ss",
      "00:00:00.500",
      "-i",
      video,
      "-frames:v",
      "1",
      "-q:v",
      "2",
      outputPath,
    ],
    60_000,
  );
}

function runFfmpeg(
  args: string[],
  signal: AbortSignal,
  onLine: (line: string) => Promise<void>,
) {
  return new Promise<void>((resolvePromise, reject) => {
    const child = spawn("ffmpeg", args, {
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      signal,
    });
    let buffer = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/u);
      buffer = lines.pop() ?? "";
      lines.forEach((line) => void onLine(line));
    });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr = `${stderr}${chunk}`.slice(-8000);
    });
    child.once("error", reject);
    child.once("exit", (code, signalName) =>
      code === 0
        ? resolvePromise()
        : reject(
            new Error(
              `FFMPEG_FAILED:${code ?? signalName}:${stderr.slice(-1500)}`,
            ),
          ),
    );
  });
}

function run(command: "ffmpeg" | "ffprobe", args: string[], timeoutMs: number) {
  return new Promise<{ stdout: string; stderr: string }>(
    (resolvePromise, reject) => {
      const child = spawn(command, args, {
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
        timeout: timeoutMs,
      });
      let stdout = "";
      let stderr = "";
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        stdout += chunk;
      });
      child.stderr.on("data", (chunk: string) => {
        stderr = `${stderr}${chunk}`.slice(-8000);
      });
      child.once("error", reject);
      child.once("exit", (code) =>
        code === 0
          ? resolvePromise({ stdout, stderr })
          : reject(
              new Error(
                `${command.toUpperCase()}_FAILED:${code}:${stderr.slice(-1500)}`,
              ),
            ),
      );
    },
  );
}
