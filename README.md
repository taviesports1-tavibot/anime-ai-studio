# Anime AI Studio

Русскоязычная mobile-first ИИ-студия для оригинальных вертикальных видео TikTok, YouTube Shorts и Instagram Reels. Пользователь управляет проектом с телефона; AI-запросы, хранение, очередь и FFmpeg-рендер выполняются серверной инфраструктурой.

> Статус: активная MVP-разработка в `feature/anime-ai-studio-mvp`. Без Supabase/AI credentials production flow не считается готовым. Local mock явно помечен и запрещён в production.

## Возможности текущей ветки

- PWA, iPhone safe areas, desktop/tablet layout, русская навигация.
- 10-шаговый мастер: тема → идеи → сценарий → голос → медиа → сцены → субтитры → музыка → рендер → preview.
- Strict TypeScript, Zod, React Hook Form.
- Supabase Auth SSR, полная PostgreSQL schema, RLS и private Storage.
- Заменяемые AI/TTS/storage/render/publishing/moderation/cost providers.
- OpenAI Structured Outputs и development-only mock.
- BullMQ + Redis, отдельный Docker worker, safe FFmpeg/ffprobe, cancel/retry/timeout/progress.
- MP4 1080×1920 и полный private ZIP export.
- Copyright confirmation, license metadata, usage/cost/audit tables.

## Быстрый запуск интерфейса

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Отдельная база Anime AI Studio уже создана, миграции и RLS применены. Без server secrets идеи и сценарий работают только в development mock; production AI/TTS/render остаются выключенными до выполнения [OWNER_ACTIONS.md](./OWNER_ACTIONS.md).

## Документация

- [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [SETUP.md](./SETUP.md)
- [DEPLOYMENT.md](./DEPLOYMENT.md)
- [SECURITY.md](./SECURITY.md)
- [COPYRIGHT.md](./COPYRIGHT.md)
- [OWNER_ACTIONS.md](./OWNER_ACTIONS.md)
- [API.md](./API.md), [DATABASE.md](./DATABASE.md), [WORKER.md](./WORKER.md), [TESTING.md](./TESTING.md)

## Правовой принцип

Приложение не скачивает серии, не обходит DRM, не удаляет водяные знаки и не публикует без preview и явного подтверждения. Каждый загружаемый файл требует подтверждения прав.
