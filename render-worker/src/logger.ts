import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: [
      "*.token",
      "*.access_token",
      "*.refresh_token",
      "*.signedUrl",
      "*.authorization",
      "req.headers.cookie",
    ],
    censor: "[REDACTED]",
  },
});
