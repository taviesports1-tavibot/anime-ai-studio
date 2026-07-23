import { z } from "zod";

export const uploadRequestSchema = z.object({
  projectId: z.string().uuid(),
  fileName: z.string().min(1).max(180),
  mimeType: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
    "video/mp4",
    "video/webm",
    "audio/mpeg",
    "audio/wav",
  ]),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(250 * 1024 * 1024),
  rightsConfirmed: z.literal(true),
  source: z.string().trim().min(1).max(300),
  licenseType: z.enum([
    "own",
    "licensed",
    "public_domain",
    "creative_commons",
    "author_permission",
    "ai_generated",
    "unknown",
  ]),
});

export function safeStorageName(original: string) {
  const extension = original
    .toLowerCase()
    .match(/\.(jpe?g|png|webp|mp4|webm|mp3|wav)$/u)?.[1];
  if (!extension) throw new Error("Недопустимое расширение файла");
  return `${crypto.randomUUID()}.${extension === "jpeg" ? "jpg" : extension}`;
}
