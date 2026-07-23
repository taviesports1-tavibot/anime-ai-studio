# Архитектура

## Решение

Web-приложение работает на Next.js App Router. Vercel/Sites обслуживает UI и короткие API-запросы; длительный FFmpeg-процесс выполняет отдельный Docker-worker. PostgreSQL Supabase хранит доменные данные, usage/cost/audit, а Supabase Storage — приватные файлы.

```mermaid
flowchart TD
  A["iPhone / Browser"] --> B["Next.js Web + API"]
  B --> C["Supabase Auth / PostgreSQL / Storage"]
  B --> D["OpenAI / TTS providers"]
  B --> E["pgmq render_jobs"]
  E --> F["Docker render worker"]
  F --> C
  F --> G["FFmpeg / ffprobe"]
```

## Почему Postgres Queue (pgmq)

MVP использует `pgmq`, потому что Supabase уже является обязательной инфраструктурой. Очередь durable, транзакционно близка к данным проекта и не требует отдельного Redis-кластера. Worker читает очередь через прямое server-only соединение, а браузеру schema `pgmq` не открывается. BullMQ остаётся возможной заменой за `RenderProvider`, если нагрузка потребует Redis.

## Границы модулей

- `app/`, `components/`: UI; никаких прямых OpenAI/ElevenLabs вызовов.
- `app/api/`: аутентификация, Zod, ownership, rate/cost checks, идемпотентность.
- `lib/providers/`: `LLMProvider`, `TTSProvider`, `ImageProvider`, `StorageProvider`, `RenderProvider`, `PublishingProvider`, `ModerationProvider`, `CostEstimator`.
- `supabase/`: миграции, RLS и storage policies.
- `render-worker/`: queue consumer, safe media validation, FFmpeg, export.

## Жизненный цикл рендера

1. API проверяет сессию, владение, лицензии и лимиты.
2. Создаёт `render_jobs` с уникальным idempotency key и отправляет message в `pgmq`.
3. Worker атомарно переводит job в `processing`, скачивает только приватные объекты пользователя.
4. `file-type`, `ffprobe` и ограничения проверяют содержимое; аргументы FFmpeg формирует сервер.
5. Worker загружает MP4/thumbnail/ZIP, сохраняет metadata, обновляет job/project и notification.
6. UI получает прогресс и запрашивает короткую signed URL.

## Замена провайдеров

Бизнес-операции зависят только от интерфейсов в `lib/providers/contracts.ts`. Provider выбирается на сервере по конфигурации. Mock разрешён только при `NODE_ENV !== production`.
