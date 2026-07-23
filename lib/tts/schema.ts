import { z } from "zod";

export const voiceRequestSchema = z.object({
  text: z.string().trim().min(1).max(12_000),
  voiceId: z.string().trim().min(1).max(120),
  style: z.enum([
    "спокойный",
    "энергичный",
    "драматичный",
    "юмористический",
    "загадочный",
    "эпический",
  ]),
  speed: z.number().min(0.7).max(1.2),
  stability: z.number().min(0).max(1),
  similarityBoost: z.number().min(0).max(1).default(0.7),
});

export const previewRequestSchema = voiceRequestSchema.extend({
  text: z.string().trim().min(1).max(240),
  projectId: z.string().uuid().optional(),
  idempotencyKey: z.string().uuid(),
});

export const generationRequestSchema = voiceRequestSchema.extend({
  projectId: z.string().uuid(),
  idempotencyKey: z.string().uuid(),
});
