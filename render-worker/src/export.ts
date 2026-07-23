import { readFile, writeFile } from "node:fs/promises";
import JSZip from "jszip";

export type ExportInput = {
  outputPath: string;
  videoPath: string;
  thumbnailPath: string;
  voiceoverPath?: string;
  script: string;
  title: string;
  description: string;
  hashtags: string[];
  subtitlesSrt: string;
  subtitlesVtt: string;
  metadata: Record<string, unknown>;
  sources: Array<Record<string, unknown>>;
  licenses: Array<Record<string, unknown>>;
};

export async function createExportZip(input: ExportInput) {
  const zip = new JSZip();
  zip.file("video.mp4", await readFile(input.videoPath));
  zip.file("thumbnail.jpg", await readFile(input.thumbnailPath));
  if (input.voiceoverPath)
    zip.file("voiceover.mp3", await readFile(input.voiceoverPath));
  zip.file("subtitles.srt", input.subtitlesSrt);
  zip.file("subtitles.vtt", input.subtitlesVtt);
  zip.file("script.txt", input.script);
  zip.file("title.txt", input.title);
  zip.file("description.txt", input.description);
  zip.file("hashtags.txt", input.hashtags.join(" "));
  zip.file("metadata.json", JSON.stringify(input.metadata, null, 2));
  zip.file("sources.json", JSON.stringify(input.sources, null, 2));
  zip.file("license-report.json", JSON.stringify(input.licenses, null, 2));
  zip.file("project-summary.html", summaryHtml(input));
  const bytes = await zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  await writeFile(input.outputPath, bytes, { flag: "wx" });
}

function summaryHtml(input: ExportInput) {
  const escape = (value: string) =>
    value
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  return `<!doctype html><html lang="ru"><meta charset="utf-8"><title>${escape(input.title)}</title><style>body{font:16px system-ui;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.6}pre{white-space:pre-wrap}</style><h1>${escape(input.title)}</h1><p>${escape(input.description)}</p><h2>Сценарий</h2><pre>${escape(input.script)}</pre><h2>Правовой отчёт</h2><p>Проверьте источники и лицензии перед публикацией. Монтаж и ИИ-озвучка не гарантируют отсутствие нарушения авторских прав.</p></html>`;
}
