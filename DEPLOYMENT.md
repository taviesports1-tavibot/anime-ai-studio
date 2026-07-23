# Production deployment

## Sites / web

1. Сохраняйте checkpoint только после `typecheck`, ESLint, тестов и production build.
2. Добавьте Supabase publishable values и server-only OpenAI/TTS/worker secrets в Sites Environment Variables.
3. После изменения variables обязательно сделайте новый deployment.
4. Не добавляйте `DATABASE_URL` или `QUEUE_REDIS_URL` в browser variables.
5. Не выполняйте FFmpeg в web runtime.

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
4. Autoscale по BullMQ queue depth; graceful shutdown закрывает Worker, Queue, Redis и PostgreSQL.
5. `/health` доступен мониторингу. `/internal/enqueue` принимает только Bearer `WORKER_SHARED_SECRET`.

## Queue

BullMQ использует отдельный Redis через `QUEUE_REDIS_URL`, доступный только worker. Job ID совпадает с UUID `render_jobs`, поэтому повторный enqueue идемпотентен. Настроены exponential backoff, stalled-job recovery и ограниченное хранение завершённых/неудачных задач.

## Домен и HTTPS

Добавьте custom domain в Sites, настройте DNS, дождитесь TLS, включите HSTS только после проверки всех subdomains. Auth/OAuth callbacks должны точно совпадать с HTTPS URL.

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
