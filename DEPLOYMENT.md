# Production deployment

## Vercel / web

1. Подключите GitHub и выберите feature/release branch.
2. Runtime Node.js 22; build `npm run build`.
3. Добавьте Supabase publishable значения и server-only OpenAI/TTS/DB secrets.
4. Включите deployment protection для preview.
5. Не выполняйте FFmpeg в Function.

## Supabase

1. Регион рядом с worker.
2. `supabase db push`, затем `supabase db lint`.
3. Проверьте RLS каждой public table и private buckets.
4. Настройте Auth Site URL/callback, backups, PITR при доступности и alerts.
5. Используйте pooled URL для web и direct/подходящий connection для worker.

## Worker hosting

1. Build `render-worker/Dockerfile`.
2. Минимум 2 vCPU, 2–4 GB RAM, 10 GB ephemeral disk.
3. Один concurrent job/container до нагрузочных тестов.
4. Autoscale по queue depth; graceful termination должен дать job visibility timeout завершиться.
5. `/health` доступен мониторингу; другие endpoints отсутствуют.

## Queue

`pgmq` находится в Supabase PostgreSQL. Browser permissions не выдаются. Наблюдайте depth/oldest message/failed jobs. Visibility timeout должен превышать обычный heartbeat, но stuck jobs переводятся в retry только идемпотентно.

## Домен и HTTPS

Добавьте custom domain в Vercel/Sites, настройте DNS, дождитесь TLS, включите HSTS только после проверки всех subdomains. Auth/OAuth callbacks должны точно совпадать с HTTPS URL.

## Secrets

Используйте platform secret manager. Разделяйте staging/production keys. Ротация описана в `SECURITY.md`. Не экспортируйте secrets в ZIP, логи или client source maps.

## Monitoring

- Web `/api/health`, worker `/health`.
- DB connection, queue depth, FFmpeg availability, provider probes.
- Alerts: failed render rate, oldest queued job, disk/RAM, 80/100% cost, auth anomalies.
- Structured fields: requestId, hashed/short userId, projectId, jobId, operation, duration, status, errorCode.

## Release procedure

1. Typecheck/lint/tests/build.
2. DB backup and forward-compatible migration.
3. Deploy worker, verify health.
4. Deploy web, smoke test registration → private preview → ZIP.
5. Проверить copyright/license warnings и отсутствие public Storage.
6. Только затем переключить domain/traffic.
