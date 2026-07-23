# Действия владельца с iPhone

Не отправляйте API-ключи, database password или токены в чат. Не сохраняйте их в Notes без блокировки и не добавляйте в GitHub. Все секреты вводятся только в поля **Environment Variables / Secrets** соответствующего сервиса.

## Что уже сделано

- Создан отдельный Supabase-проект **Anime AI Studio** в той же организации, где находится TaVi.
- Project ref Anime AI Studio: `zopjhwohddmsxsbxwzth`.
- TaVi не изменялся.
- Применены четыре миграции, созданы 30 таблиц, 6 приватных buckets и 15 шаблонов.
- Supabase Security Advisor: 0 предупреждений.
- В Sites уже сохранены публичные `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` и `APP_URL`.
- Настоящие секреты OpenAI, ElevenLabs, Supabase и worker ещё не добавлены.

## 1. Закончить настройку Supabase

1. В Safari откройте [проект Anime AI Studio](https://supabase.com/dashboard/project/zopjhwohddmsxsbxwzth).
2. Нажмите **Authentication → URL Configuration**.
3. В **Site URL** укажите `https://anime-ai-studio.ukrainestyle.chatgpt.site`.
4. В **Redirect URLs** добавьте `https://anime-ai-studio.ukrainestyle.chatgpt.site/auth/callback`.
5. Сохраните.
6. Откройте **Project Settings → API Keys → Publishable and secret API keys**.
7. Создайте отдельный **Secret key** для web/worker. Современный `sb_secret_…` предпочтительнее legacy `service_role`.
8. Не копируйте его в чат. Сохраните в password manager; ниже он вводится как `SUPABASE_SERVICE_ROLE_KEY`.
9. Откройте **Connect → ORMs / Connection string** и скопируйте строку подключения Postgres для постоянного worker. Если direct connection недоступен по IPv4, выберите **Session pooler**.
10. Убедитесь, что строка требует SSL. Это значение `DATABASE_URL`.

Проверка: **Table Editor** показывает таблицы `profiles`, `projects`, `render_jobs`; **Storage** показывает приватные `user-media`, `voiceovers`, `renders`, `thumbnails`, `exports`, `temporary-files`.

## 2. Получить OpenAI key

1. Откройте [OpenAI Platform](https://platform.openai.com/).
2. Создайте отдельный Project для Anime AI Studio.
3. В **API keys** создайте restricted project key.
4. В **Billing / Limits** задайте месячный бюджет и предупреждения.
5. Сохраните:
   - `OPENAI_API_KEY` — созданный секрет;
   - `OPENAI_MODEL` — модель, доступная этому project, по умолчанию код ожидает `gpt-5.6`.

OpenAI API оплачивается отдельно от подписки ChatGPT. Без пополненного API-баланса реальная генерация не заработает.

## 3. Получить ElevenLabs key и voice ID

1. Откройте [ElevenLabs](https://elevenlabs.io/) и войдите.
2. В настройках API создайте restricted key.
3. В **Voices** выберите стандартный голос, разрешённый вашим тарифом.
4. Скопируйте его Voice ID.
5. Сохраните:
   - `ELEVENLABS_API_KEY`;
   - `ELEVENLABS_DEFAULT_VOICE_ID`;
   - `ELEVENLABS_MODEL_ID=eleven_multilingual_v2`.

Бесплатного тарифа может хватить для короткой проверки, но коммерческие права и лимит символов зависят от текущего плана ElevenLabs. Клонирование голосов в MVP отключено.

## 4. Создать Redis и worker в Railway

Для постоянного FFmpeg-worker Sites не подходит. Используется отдельный Docker service в Railway и BullMQ/Redis.

1. В Safari откройте [Railway](https://railway.com/) и создайте аккаунт.
2. Нажмите **New Project → Empty Project**.
3. Нажмите **Add Service → Database → Redis**.
4. Затем **Add Service → GitHub Repo** и выберите репозиторий Anime AI Studio.
5. В настройках worker укажите root directory `render-worker`.
6. Railway автоматически найдёт `render-worker/Dockerfile`.
7. В **Variables** worker добавьте:
   - `DATABASE_URL` — строка Supabase;
   - `QUEUE_REDIS_URL` — через **Add Reference** выберите `REDIS_URL` созданного Redis;
   - `SUPABASE_URL=https://zopjhwohddmsxsbxwzth.supabase.co`;
   - `SUPABASE_SERVICE_ROLE_KEY` — Supabase secret key;
   - `WORKER_SHARED_SECRET` — новая случайная строка не короче 32 символов;
   - `WORKER_ID=anime-render-worker-1`;
   - `WORKER_PORT=8080`;
   - `TEMP_ROOT=/tmp/anime-render`;
   - `FFMPEG_TIMEOUT_MS=1800000`;
   - `LOG_LEVEL=info`.
8. В **Settings → Healthcheck** укажите `/health`.
9. Создайте публичный Railway domain для worker. Endpoint не раскрывает секреты; постановка задач защищена `WORKER_SHARED_SECRET`.
10. Скопируйте HTTPS URL worker — это `WORKER_API_URL`.
11. Для настоящего рендера выберите тариф с минимум 2 GB RAM. Бесплатные 0.5 GB после trial недостаточны для надёжного FFmpeg 1080×1920.

## 5. Добавить секреты в web

Текущие публичные Supabase-переменные уже добавлены. В настройках проекта Anime AI Studio откройте **Settings → Environment Variables / Secrets**. На iPhone при необходимости: Safari → `aA` → **Запросить настольный веб‑сайт**.

Добавьте как secret:

- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENAI_API_KEY`
- `ELEVENLABS_API_KEY`
- `ELEVENLABS_DEFAULT_VOICE_ID`
- `WORKER_SHARED_SECRET`

Добавьте как обычные environment values:

- `OPENAI_MODEL`
- `ELEVENLABS_MODEL_ID`
- `WORKER_API_URL`

`WORKER_SHARED_SECRET` должен быть абсолютно одинаковым в Sites и Railway. `DATABASE_URL`, `QUEUE_REDIS_URL` и Supabase secret нужны worker; не добавляйте Redis URL в браузерный код.

После сохранения environment variables нужен новый deployment: откройте последнюю версию проекта и нажмите **Redeploy / Deploy**. Изменение variables без redeploy не меняет уже работающую версию.

## 6. Проверить подключения

1. Откройте главную страницу Anime AI Studio.
2. В блоке **AI-сервисы** нажмите **Проверить подключения**.
3. OpenAI, ElevenLabs и Worker / FFmpeg должны показать **настроен**.
4. Если показано **ошибка конфигурации**, проверьте имя переменной и права ключа.
5. Если показано **временно недоступен**, проверьте Railway deployment, Redis и `/health`.

Статус «настроен» появляется только после реального server-side probe; endpoint не возвращает ключи.

## 7. После этого сообщить только о готовности

Не присылайте значения. Достаточно написать: **«Секреты добавлены, Railway worker зелёный»**. После этого можно запустить реальный сквозной тест на оригинальном fixture без чужих аниме-материалов.

## Стоимость сервисов

- Supabase-проект сейчас создан без дополнительной фиксированной платы; лимиты зависят от плана организации.
- Railway: есть trial; production FFmpeg обычно требует платного Hobby или выше. Актуальные условия: [Railway Pricing](https://railway.com/pricing).
- OpenAI: оплата по API usage; подписка ChatGPT API не включает.
- ElevenLabs: лимит символов и коммерческие права зависят от плана.

Код не показывает выдуманную цену. Если провайдер не возвращает стоимость в долларах, интерфейс явно показывает только количество токенов/символов и помечает стоимость как неизвестную.
