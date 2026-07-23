# План реализации Anime AI Studio

Дата обновления: 2026-07-23. Рабочая ветка: `feature/anime-ai-studio-mvp`. В `main` находится только технический Sites-starter; изменения MVP туда не объединялись.

## Текущий статус

| Этап | Статус | Результат |
|---|---|---|
| 1. Аудит, план, архитектура | выполнено | Репозиторий изучен, ветка создана, риски и ключи описаны |
| 2. Next.js, strict TS, UI, PWA | выполнено | Mobile-first shell, нижняя навигация, dashboard, PWA, safe-area |
| 3. Supabase, Auth, DB, RLS, Storage | код готов; внешний запуск заблокирован | SSR-клиенты, Auth UI, полная миграция, приватные buckets и RLS |
| 4. Идеи и сценарии | основа готова | Provider abstraction, OpenAI + dev mock, Zod API, редактор и claims |
| 5. TTS | в работе | Интерфейс провайдера готов; production-вызов и UI-плеер требуют завершения |
| 6. Медиа и лицензии | основа готова | Signed upload API, ограничения, обязательное подтверждение прав, таблицы |
| 7. Сцены, таймлайн, субтитры, музыка | основа готова | Схема, UI и worker-потребители; CRUD/drag-and-drop ещё не завершены |
| 8. Queue и render worker | код готов, инфраструктура не подключена | pgmq, Docker, safe FFmpeg, progress/cancel/retry/timeout, приватная загрузка |
| 9. Preview и ZIP | worker-реализация готова | MP4/thumbnail/субтитры/metadata/license report/HTML/ZIP |
| 10. Публикации | отложено до credentials | Экспорт работает архитектурно; TikTok/Instagram не имитируются |
| 11. Аналитика, лимиты, admin | схема готова, UI в работе | Таблицы, RLS, лимиты; формы и агрегаты требуют завершения |
| 12. Тесты и аудит | в работе | Unit/worker tests и E2E ещё дополняются |

## Блокеры

- Sites checkpoint не сохраняет feature branches и отказался работать вне `main`. Merge/перенос в `main` не выполнялся согласно требованию владельца.
- Нет Supabase project reference, URL, publishable key и server connection string.
- Нет OpenAI и ElevenLabs ключей. В development разрешён только явно маркированный mock; в production он запрещён.
- Нет production worker-хостинга и домена.
- Нет YouTube OAuth credentials; публикация не должна включаться без них.

## Действия владельца

Все точные шаги находятся в [OWNER_ACTIONS.md](./OWNER_ACTIONS.md). Разработка не блокируется: локальные mock-режимы покрывают интерфейс и тесты.

## Проверки

- Baseline Sites build: пройден.
- Web strict typecheck: пройден.
- Worker strict typecheck и build: пройдены.
- ESLint: пройден без отключения правил.
- Vitest web/API: 4 файла, 8 тестов — пройдены.
- Vitest worker/FFmpeg: 1 файл, 3 теста — пройдены, включая реальный MP4.
- Production build + artifact validation + HTML smoke: пройдены.
- Playwright E2E: тесты созданы, но запуск заблокирован 120-секундным таймаутом локального Cloudflare runtime; browser preview также заблокирован клиентской средой. Это инфраструктурный blocker, не пройденный тест.
