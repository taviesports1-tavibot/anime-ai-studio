# Решение проблем

## «Supabase не настроен»

Проверьте `NEXT_PUBLIC_SUPABASE_URL` и publishable key, затем перезапустите dev server. Service role не нужен браузеру.

## Идеи работают локально, но production возвращает ошибку

Это ожидаемо без `OPENAI_API_KEY`: mock специально запрещён в production. Добавьте server secret и проверьте provider health.

## Render остаётся queued

Проверьте worker `/health`, `DATABASE_URL`, extension/queue `pgmq`, логи `worker_loop` и доступ worker к Supabase. Не меняйте job вручную на completed.

## FFmpeg failed

Проверьте magic MIME, `ffprobe`, supported codec, RAM/disk и timeout. Пользовательское имя файла не должно попадать в команду; worker использует UUID temp name.

## Нет доступа к файлу

Bucket должен быть private; путь начинается с user UUID. Запрашивайте новую signed URL, не сохраняйте старую публично.

## Ошибка RLS

Убедитесь, что запрос выполняется с user session и `owner_id = auth.uid()`. Не «исправляйте» это использованием service role в browser.

## Двойная задача

Повторите запрос с тем же idempotency key. API вернёт существующую job. Для retry создаётся новая job, связанная с тем же проектом.

## iPhone не устанавливает PWA

Нужен HTTPS, Safari, корректный manifest и icons. Откройте Поделиться → «На экран “Домой”». Private/incognito режим может ограничивать установку.
