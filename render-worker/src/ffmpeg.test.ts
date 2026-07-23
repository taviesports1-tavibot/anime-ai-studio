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
    await writeFile(
      image,
      Buffer.concat([Buffer.from("P6\n32 32\n255\n"), pixels]),
    );
    await renderVertical(
      {
        scenes: [{ path: image, durationSeconds: 0.5 }],
        outputPath: output,
        tempRoot: root,
      },
      new AbortController().signal,
      async () => {},
    );
    expect((await stat(output)).size).toBeGreaterThan(1000);
  }, 30_000);

  it("отклоняет путь вне temp root", async () => {
    const root = await mkdtemp(join(tmpdir(), "anime-worker-test-"));
    await expect(
      renderVertical(
        {
          scenes: [{ path: "/etc/passwd", durationSeconds: 1 }],
          outputPath: join(root, "bad.mp4"),
          tempRoot: root,
        },
        new AbortController().signal,
        async () => {},
      ),
    ).rejects.toThrow("UNSAFE_PATH");
  });

  it("поддерживает отмену до запуска", async () => {
    const root = await mkdtemp(join(tmpdir(), "anime-worker-test-"));
    const image = join(root, "scene.ppm");
    await writeFile(
      image,
      Buffer.concat([Buffer.from("P6\n2 2\n255\n"), Buffer.alloc(12)]),
    );
    const controller = new AbortController();
    controller.abort();
    await expect(
      renderVertical(
        {
          scenes: [{ path: image, durationSeconds: 10 }],
          outputPath: join(root, "cancel.mp4"),
          tempRoot: root,
        },
        controller.signal,
        async () => {},
      ),
    ).rejects.toThrow();
  });

  it("собирает голос, ducking-музыку и безопасные субтитры", async () => {
    const root = await mkdtemp(join(tmpdir(), "anime-worker-audio-test-"));
    const image = join(root, "scene.ppm");
    const voice = join(root, "voice.wav");
    const music = join(root, "music.wav");
    const subtitles = join(root, "subtitles.srt");
    const output = join(root, "video.mp4");
    await writeFile(
      image,
      Buffer.concat([
        Buffer.from("P6\n32 32\n255\n"),
        Buffer.alloc(32 * 32 * 3, 64),
      ]),
    );
    await writeFile(voice, wavFixture(440));
    await writeFile(music, wavFixture(220));
    await writeFile(
      subtitles,
      "1\n00:00:00,000 --> 00:00:00,800\nОРИГИНАЛЬНЫЙ ТЕСТ\n",
    );

    await renderVertical(
      {
        scenes: [{ path: image, durationSeconds: 1 }],
        voiceoverPath: voice,
        music: {
          path: music,
          volume: 0.15,
          fadeInSeconds: 0.1,
          fadeOutSeconds: 0.1,
          loop: false,
          trimStartSeconds: 0,
          ducking: true,
        },
        subtitlesPath: subtitles,
        outputPath: output,
        tempRoot: root,
      },
      new AbortController().signal,
      async () => {},
    );

    expect((await stat(output)).size).toBeGreaterThan(5_000);
  }, 30_000);
});

function wavFixture(frequency: number) {
  const sampleRate = 44_100;
  const samples = sampleRate;
  const pcm = Buffer.alloc(samples * 2);
  for (let index = 0; index < samples; index += 1) {
    const sample =
      Math.sin((2 * Math.PI * frequency * index) / sampleRate) * 4_000;
    pcm.writeInt16LE(Math.round(sample), index * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
