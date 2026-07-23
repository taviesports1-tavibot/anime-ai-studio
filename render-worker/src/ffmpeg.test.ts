import { mkdtemp, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { renderVertical } from "./ffmpeg.js";

describe("safe FFmpeg render", () => {
  it("создаёт вертикальный MP4 из безопасного собственного fixture", async () => {
    const root = await mkdtemp(join(tmpdir(), "anime-worker-test-"));
    const image = join(root, "scene.ppm");
    const output = join(root, "video.mp4");
    const pixels = Buffer.alloc(32 * 32 * 3, 96);
    await writeFile(image, Buffer.concat([Buffer.from("P6\n32 32\n255\n"), pixels]));
    await renderVertical({ scenes: [{ path: image, durationSeconds: 0.5 }], outputPath: output, tempRoot: root }, new AbortController().signal, async () => {});
    expect((await stat(output)).size).toBeGreaterThan(1000);
  }, 30_000);

  it("отклоняет путь вне temp root", async () => {
    const root = await mkdtemp(join(tmpdir(), "anime-worker-test-"));
    await expect(renderVertical({ scenes: [{ path: "/etc/passwd", durationSeconds: 1 }], outputPath: join(root, "bad.mp4"), tempRoot: root }, new AbortController().signal, async () => {})).rejects.toThrow("UNSAFE_PATH");
  });

  it("поддерживает отмену до запуска", async () => {
    const root = await mkdtemp(join(tmpdir(), "anime-worker-test-"));
    const image = join(root, "scene.ppm");
    await writeFile(image, Buffer.concat([Buffer.from("P6\n2 2\n255\n"), Buffer.alloc(12)]));
    const controller = new AbortController();
    controller.abort();
    await expect(renderVertical({ scenes: [{ path: image, durationSeconds: 10 }], outputPath: join(root, "cancel.mp4"), tempRoot: root }, controller.signal, async () => {})).rejects.toThrow();
  });
});
