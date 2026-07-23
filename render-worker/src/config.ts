import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  WORKER_ID: z.string().default(`worker-${process.pid}`),
  WORKER_PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  POLL_INTERVAL_MS: z.coerce.number().int().min(500).max(30000).default(2000),
  TEMP_ROOT: z.string().default("/tmp/anime-render"),
  FFMPEG_TIMEOUT_MS: z.coerce.number().int().min(60000).max(7200000).default(1800000),
});

export const config = schema.parse(process.env);
