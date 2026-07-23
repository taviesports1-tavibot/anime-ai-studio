# Архитектура

## Решение

Web-приложение работает на Next.js App Router. Sites обслуживает UI и короткие API-запросы; длительный FFmpeg-процесс выполняет отдельный Docker-worker. PostgreSQL Supabase хранит доменные данные, usage/cost/audit, а Supabase Storage — приватные файлы.

```mermaid
flowchart TD
  A["iPhone / Browser"] --> B["Next.js Web + API"]
  B --> C["Supabase Auth / PostgreSQL / Storage"]
  B --> D["OpenAI / TTS providers"]
  B --> E["Worker enqueue API"]
  E --> H["BullMQ / Redis"]
  H --> F["Docker render worker"]
  F --> C
  F --> G["FFmpeg / ffprobe"]
```

## Почему BullMQ + Redis

Sites выполняет только короткие HTTP-запросы и не открывает прямое TCP-соединение с Postgres/Redis. Web создаёт идемпотентную запись `render_jobs`, затем вызывает защищённый `/internal/enqueue` отдельного worker. Worker проверяет эту запись в PostgreSQL и только после этого добавляет job в BullMQ. Redis обеспечивает durable retries, backoff, stalled-job recovery и независимое масштабирование FFmpeg-контейнеров.

`WORKER_SHARED_SECRET` передаётся только между web API и worker по HTTPS. Redis и `DATABASE_URL` существуют только в worker environment.

## Границы модулей

- `app/`, `components/`: UI; никаких прямых OpenAI/ElevenLabs вызовов.
- `app/api/`: аутентификация, Zod, ownership, rate/cost checks, идемпотентность.
- `lib/providers/`: `LLMProvider`, `TTSProvider`, `ImageProvider`, `StorageProvider`, `RenderProvider`, `PublishingProvider`, `ModerationProvider`, `CostEstimator`.
- `supabase/`: миграции, RLS и storage policies.
- `render-worker/`: queue consumer, safe media validation, FFmpeg, export.

## Жизненный цикл рендера

1. API проверяет сессию, владение, лицензии и лимиты.
2. Создаёт `render_jobs` с уникальным idempotency key и вызывает защищённый worker enqueue endpoint.
3. Worker сверяет `job/owner/project`, добавляет job в BullMQ с тем же UUID и exponential backoff.
4. Worker атомарно переводит job в `processing`, скачивает только приватные объекты пользователя.
5. `file-type`, `ffprobe` и ограничения проверяют содержимое; аргументы FFmpeg формирует сервер.
6. Worker загружает MP4/thumbnail/ZIP, сохраняет metadata, обновляет job/project и notification.
7. UI получает прогресс и запрашивает короткую signed URL.

## Замена провайдеров

Бизнес-операции зависят только от интерфейсов в `lib/providers/contracts.ts`. Provider выбирается на сервере по конфигурации. Mock разрешён только при `NODE_ENV !== production`.
