# Rendering worker

Worker находится в `render-worker/` и не запускается в Vercel serverless request.

Локально:

```bash
cd render-worker
npm install
npm run typecheck
docker build -t anime-ai-studio-worker .
docker run --env-file ../.env.local -p 8080:8080 anime-ai-studio-worker
```

Алгоритм: read `pgmq` → claim DB job → download private assets → magic bytes + ffprobe → safe FFmpeg → thumbnail → ZIP → private upload → atomic statuses/notification.

FFmpeg получает массив аргументов и `shell: false`. Пользовательская строка не становится командой. Temp directory уникален для job; production hosting должен очищать `/tmp` после процесса/рестарта. Concurrency по умолчанию один job на container.
