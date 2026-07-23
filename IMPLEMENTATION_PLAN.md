# План реализации Anime AI Studio

Дата обновления: 2026-07-23. Рабочая ветка `feature/anime-ai-studio-mvp` сохранена. Владелец отдельно разрешил fast-forward проверенных коммитов в Sites `main` для checkpoint и деплоя.

## Текущий статус

| Этап                                 | Статус                                  | Результат                                                                                              |
| ------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 1. Аудит, план, архитектура          | выполнено                               | Репозиторий изучен, ветка создана, риски и ключи описаны                                               |
| 2. Next.js, strict TS, UI, PWA       | выполнено                               | Mobile-first shell, нижняя навигация, dashboard, PWA, safe-area                                        |
| 3. Supabase, Auth, DB, RLS, Storage  | production schema развёрнута            | Отдельный проект, 4 миграции, 30 RLS-таблиц, 6 private buckets, Security Advisor: 0                    |
| 4. Идеи и сценарии                   | production-код готов                    | OpenAI Responses API, Structured Outputs, timeout/retry/idempotency, usage, rewrite, metadata и мастер |
| 5. TTS                               | production-код готов                    | ElevenLabs voices/preview/full generation, timing, private Storage, usage и мастер                     |
| 6. Медиа и лицензии                  | production-код готов                    | Direct signed upload, проверка реальных байтов worker, подтверждение прав и лицензии                   |
| 7. Сцены, таймлайн, субтитры, музыка | MVP-поток готов                         | CRUD сцен и cues, автокомпоновка, редактирование субтитров, музыка и worker-потребители                |
| 8. Queue и render worker             | код готов, инфраструктура не подключена | BullMQ/Redis, protected enqueue, Docker, safe FFmpeg, progress/cancel/retry/timeout/cleanup            |
| 9. Preview и ZIP                     | MVP-поток готов                         | Signed preview/download, MP4/thumbnail/субтитры/metadata/license report/HTML/ZIP                       |
| 10. Публикации                       | отложено до credentials                 | Экспорт работает архитектурно; TikTok/Instagram не имитируются                                         |
| 11. Аналитика, лимиты, admin         | MVP-основа готова                       | Таблицы, RLS, фактический usage и лимиты; расширенные формы и агрегаты отложены                        |
| 12. Тесты и аудит                    | текущий код проверен                    | Typecheck, ESLint, unit/API/integration, worker/FFmpeg, build/HTML и Playwright пройдены               |

## Блокеры

- Supabase project, schema и public key настроены; отсутствуют только server secret и `DATABASE_URL`.
- Нет OpenAI и ElevenLabs ключей. В development разрешён только явно маркированный mock; в production он запрещён.
- Нет Redis и production worker deployment/URL.
- Нет YouTube OAuth credentials; публикация не должна включаться без них.

## Действия владельца

Все точные шаги находятся в [OWNER_ACTIONS.md](./OWNER_ACTIONS.md). Разработка не блокируется: локальные mock-режимы покрывают интерфейс и тесты.

## Проверки

- Baseline Sites build: пройден.
- Prettier: пройден.
- Web и worker strict typecheck: пройдены.
- ESLint: пройден.
- Vitest web/API/unit/integration: 7 файлов, 14 тестов — пройдены, включая безопасный health API.
- Vitest worker/FFmpeg: 1 файл, 4 теста — пройдены, включая реальный MP4 и сборку с голосом, музыкой, ducking и субтитрами.
- Production build + artifact validation + HTML smoke: пройдены.
- Playwright E2E: 4/4 пройдены в desktop и iPhone viewport.
- Supabase RLS SQL test: пройден (`rls_security_ok`), Security Advisor: 0 замечаний.
- Реальный provider E2E не запускался: отсутствуют OpenAI/ElevenLabs/worker secrets и production worker deployment.
