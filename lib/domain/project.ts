import { z } from "zod";

export const VIDEO_FORMATS = [
  "интересные факты",
  "теория",
  "разбор персонажа",
  "сравнение персонажей",
  "кто сильнее",
  "топ",
  "объяснение",
  "рекомендация",
  "новость",
  "история персонажа",
  "объяснение концовки",
  "юмористический ролик",
  "подборка",
  "краткий обзор",
] as const;

export const MOODS = [
  "спокойное",
  "энергичное",
  "драматичное",
  "загадочное",
  "юмористическое",
  "эпическое",
] as const;
export const DURATIONS = [30, 45, 60, 90] as const;
export const SPOILER_LEVELS = [
  "без спойлеров",
  "лёгкие спойлеры",
  "полные спойлеры",
] as const;

export const projectBriefSchema = z.object({
  animeTitle: z.string().trim().min(1, "Укажите название аниме").max(120),
  topic: z
    .string()
    .trim()
    .min(3, "Опишите тему минимум тремя символами")
    .max(500),
  characters: z.string().trim().max(300),
  format: z.enum(VIDEO_FORMATS),
  mood: z.enum(MOODS),
  durationSeconds: z.union([
    z.literal(30),
    z.literal(45),
    z.literal(60),
    z.literal(90),
  ]),
  platform: z.enum(["TikTok", "YouTube Shorts", "Instagram Reels"]),
  language: z.enum(["Русский", "Украинский", "Английский"]),
  spoilerLevel: z.enum(SPOILER_LEVELS),
  ageRating: z.enum(["0+", "6+", "12+", "16+", "18+"]),
  instructions: z.string().trim().max(1500),
});

export type ProjectBrief = z.infer<typeof projectBriefSchema>;

export const ideaSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  hook: z.string(),
  format: z.string(),
  spoilerLevel: z.string(),
  durationSeconds: z.number(),
  factRisk: z.enum(["низкий", "средний", "высокий"]),
  copyrightRisk: z.enum(["низкий", "средний", "высокий"]),
});

export type Idea = z.infer<typeof ideaSchema>;

export const scriptSchema = z.object({
  text: z.string().min(1),
  claimsToVerify: z.array(z.string()),
  spoilerWarning: z.string().nullable(),
  estimatedSeconds: z.number().positive(),
  repeatedPhrases: z.array(z.string()).default([]),
  longSentences: z.array(z.string()).default([]),
  wordsPerMinute: z.number().positive().default(150),
});

export type GeneratedScript = z.infer<typeof scriptSchema>;

export const generatedMetadataSchema = z.object({
  titles: z.array(z.string().min(1).max(100)).length(5),
  shortDescription: z.string().min(1).max(500),
  longDescription: z.string().min(1).max(3000),
  hashtags: z
    .array(z.string().regex(/^#[\p{L}\p{N}_]+$/u))
    .min(3)
    .max(20),
  pinnedComment: z.string().min(1).max(500),
  coverText: z.string().min(1).max(80),
  spoilerWarning: z.string().nullable(),
  clickbaitRisk: z.enum(["низкий", "средний", "высокий"]),
});

export type GeneratedMetadata = z.infer<typeof generatedMetadataSchema>;
