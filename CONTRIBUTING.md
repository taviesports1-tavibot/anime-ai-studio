# Участие в разработке

1. Создавайте feature-ветку; не коммитьте напрямую в `main`.
2. Не добавляйте `.env`, токены, user media, renders или ZIP.
3. Сохраняйте strict TypeScript, Zod boundary validation, RLS и provider abstractions.
4. Не используйте `any`; исключение требует узкого комментария и теста.
5. Любой FFmpeg параметр должен происходить из внутреннего enum/числа/проверенного temp path.
6. Перед коммитом выполните typecheck, lint, unit/integration и production build.
7. Нельзя добавлять downloader, DRM bypass, watermark removal или скрытую autopublish.

Коммиты небольшие: `feat:`, `fix:`, `test:`, `docs:`, `chore:`.
