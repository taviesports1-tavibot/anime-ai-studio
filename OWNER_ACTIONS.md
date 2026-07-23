# Действия владельца

Эти действия требуют ваших аккаунтов и секретов. Не присылайте ключи в чат и не коммитьте `.env`.

## 0. Сохранение feature-ветки — текущий блокер

Локальные изменения находятся в `feature/anime-ai-studio-mvp` и не объединены с `main`. Sites checkpoint принимает только `main`, поэтому он корректно остановлен.

Выберите один вариант:

1. Разрешить отдельным сообщением перенести проверенные commits в Sites `main` для сохранения/deploy. Это будет явное разрешение, которого сейчас нет.
2. Создать/подключить private GitHub repository и сообщить его `owner/repo`; тогда feature-ветка может быть опубликована без merge в `main`.

До вашего выбора изменения не переносятся в `main`.

## 1. Supabase

1. Создайте новый проект на supabase.com.
2. Сохраните Project URL и publishable key.
3. В Database → Connect скопируйте connection string для server/worker.
4. Установите Supabase CLI и выполните `supabase link --project-ref YOUR_REF`.
5. Выполните `supabase db push`.
6. Проверьте в Storage шесть private buckets: `user-media`, `voiceovers`, `renders`, `thumbnails`, `exports`, `temporary-files`.
7. В Auth → URL Configuration добавьте локальный и production callback `/auth/callback`.
8. В Auth email template используйте корректный callback Supabase.

## 2. OpenAI

1. Создайте отдельный project и API key.
2. Установите бюджет/alerts на стороне OpenAI.
3. Добавьте `OPENAI_API_KEY` только в server environment.
4. Проверьте доступность модели из `OPENAI_MODEL`; стоимость не фиксируется в коде и должна сверяться с биллингом провайдера.

## 3. ElevenLabs или совместимый TTS

1. Создайте restricted API key.
2. Добавьте `ELEVENLABS_API_KEY` в web API и worker environment.
3. Убедитесь, что выбранные голоса разрешены для коммерческого применения.
4. Не добавляйте voice cloning без отдельного подтверждения права владельца голоса.

## 4. Worker

1. Создайте private service в Railway/Render/Fly.io из `render-worker/Dockerfile`.
2. Выделите минимум 2 vCPU, 2–4 GB RAM и 10 GB временного диска.
3. Добавьте worker-переменные из `.env.example`.
4. Ограничьте ingress; публичным может быть только `/health`.
5. Проверьте `ffmpeg -version`, `/health` и тестовый render fixture.

## 5. YouTube

Не включайте до завершения server-side OAuth:

1. Создайте Google Cloud project.
2. Включите YouTube Data API v3.
3. Настройте OAuth consent screen и redirect URI.
4. Добавьте client ID/secret и 32-byte encryption key в secrets.
5. Проведите тест с privacy `private`.

TikTok и Instagram в MVP публикуются вручную. Интерфейс не должен показывать ложный успех.
