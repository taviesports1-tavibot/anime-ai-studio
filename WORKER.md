# Rendering worker

Worker находится в `render-worker/` и не запускается внутри Sites web request.

Локально:

```bash
cd render-worker
npm install
npm run typecheck
docker build -t anime-ai-studio-worker .
docker run --env-file ../.env.local -p 8080:8080 anime-ai-studio-worker
```

Алгоритм: protected enqueue → BullMQ/Redis → claim DB job → download private rights-confirmed assets → magic bytes + ffprobe → safe FFmpeg → thumbnail → ZIP → private upload → atomic statuses/notification.

FFmpeg получает массив аргументов и `shell: false`. Пользовательская строка не становится командой. Temp directory уникален для job и удаляется в `finally`, включая ошибки и отмену. Concurrency по умолчанию один job на container.

Обязательные worker variables: `DATABASE_URL`, `QUEUE_REDIS_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `WORKER_SHARED_SECRET`. Health endpoint проверяет Redis, PostgreSQL и наличие FFmpeg/ffprobe без раскрытия URL, ключей или job payload.
