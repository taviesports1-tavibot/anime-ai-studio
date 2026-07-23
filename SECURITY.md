# Безопасность

## Threat model

Защищаем аккаунты, пользовательские медиа, OAuth/API secrets, права на материалы, бюджет и целостность worker. Основные противники: чужой авторизованный пользователь, похищенная сессия, злоупотребляющий пользователь, поддельный webhook, вредоносный медиафайл и скомпрометированный provider.

## Trust boundaries

1. Browser ↔ Next.js API: недоверенный ввод, cookies, CSRF/origin.
2. API ↔ Supabase: user JWT и RLS; service role запрещён в browser.
3. API ↔ AI/TTS: server-only keys; запросы и usage журналируются без приватного полного текста.
4. Queue ↔ worker: message не является источником истины; worker повторно читает ownership/status из DB.
5. Worker ↔ FFmpeg: только проверенные локальные файлы и внутренние аргументы; `shell: false`.
6. Storage ↔ client: private buckets и короткие signed URLs.

## Реализованные меры

- Zod validation, UUID/idempotency keys, ownership + RLS.
- Private buckets; path начинается с `auth.uid()`.
- Upload size/MIME/extension checks; worker проверяет magic bytes и `ffprobe`.
- FFmpeg/ffprobe через `spawn` без shell; timeout, AbortSignal, безопасный temp root.
- Rate limit; durable job statuses; explicit cancel/retry.
- Logs redact secrets/tokens/signed URLs/cookies.
- Service role только в worker/server environment.
- Mock provider аварийно запрещён в production.
- OAuth-публикация по умолчанию выключена.

## Открытые риски перед production

- In-memory rate limit нужно заменить распределённым лимитером/DB RPC для нескольких web instances.
- Добавить антивирусный scanner для загрузок.
- Провести Supabase RLS tests на отдельном test project.
- Добавить CSP nonces, webhook endpoints с timestamp/signature/replay table.
- Завершить transactional account deletion с OAuth revoke и Storage cleanup.
- Провести нагрузочный тест worker и ограничить concurrency.

## Ротация ключей

1. Создайте новый ключ у провайдера и добавьте как secondary secret.
2. Разверните web/worker, проверьте health и одну неплатную/малую операцию.
3. Отзовите старый ключ.
4. Проверьте audit/usage на неожиданные запросы.
5. При утечке немедленно отзовите ключ, приостановите jobs, инвалидируйте sessions/OAuth и уведомите затронутых пользователей.

Секреты нельзя печатать в логах, помещать в client bundle, export package или issue/PR.
