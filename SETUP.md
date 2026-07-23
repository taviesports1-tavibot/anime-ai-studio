# Простая настройка с нуля

## 1. Установите программы

Установите Git, Node.js 22 LTS, Docker Desktop, FFmpeg и Supabase CLI. Проверка:

```bash
git --version
node --version
npm --version
docker --version
ffmpeg -version
supabase --version
```

## 2. Создайте GitHub-репозиторий

Создайте private repository без секретов. Локально:

```bash
git init
git remote add origin YOUR_GITHUB_URL
git switch -c feature/anime-ai-studio-mvp
```

Не объединяйте ветку с `main`, пока тесты и review не завершены.

## 3. Supabase проекта

Production-проект Anime AI Studio уже создан отдельно от TaVi: `zopjhwohddmsxsbxwzth`, регион `eu-central-1`. Для другого окружения на supabase.com нажмите New project, выберите регион рядом с worker и сохраните database password в password manager.

## 4. Получите URL и ключи

Project Settings → API:

- URL → `NEXT_PUBLIC_SUPABASE_URL` и `SUPABASE_URL`;
- publishable key → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`;
- secret key (или legacy service role) → `SUPABASE_SERVICE_ROLE_KEY`, только web server и worker.

Database → Connect → connection string → `DATABASE_URL`. Никогда не помещайте database/service key в `NEXT_PUBLIC_*`.

## 5. Выполните миграции

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Локальный вариант: `supabase start && supabase db reset`.

## 6. Проверьте Storage buckets

Migration создаёт `user-media`, `voiceovers`, `renders`, `thumbnails`, `exports`, `temporary-files`. У каждого `public = false`. Не переключайте public.

## 7. Настройте OpenAI

Создайте project/restricted key, лимит и alert. Добавьте `OPENAI_API_KEY` только в `.env.local` и deployment secrets. Модель задаётся `OPENAI_MODEL`. Не фиксируйте цену вручную: сохраняйте provider usage/actual cost, а оценку помечайте.

## 8. Настройте ElevenLabs

Создайте restricted key, добавьте `ELEVENLABS_API_KEY`, проверьте коммерческие права голосов. Реальные voice clones не разрешаются без подтверждённого разрешения.

## 9. Установите FFmpeg

macOS: `brew install ffmpeg`. Ubuntu: `sudo apt install ffmpeg`. Windows: официальный build и PATH. Production worker Dockerfile уже устанавливает FFmpeg.

## 10. Настройте очередь

Создайте Redis рядом с worker. Worker получает Redis URL как `QUEUE_REDIS_URL`; web не подключается к Redis напрямую. BullMQ хранит задачи, retry/backoff и stalled-job locks, а PostgreSQL остаётся источником истины по статусу `render_jobs`.

## 11. Запустите frontend

```bash
cp .env.example .env.local
npm ci
npm run dev
```

Откройте `http://localhost:3000`.

## 12. Запустите worker

```bash
cd render-worker
npm install
npm run typecheck
docker build -t anime-ai-studio-worker .
docker run --env-file ../.env.local -p 8080:8080 anime-ai-studio-worker
```

## 13. Создайте администратора

Сначала зарегистрируйтесь обычным способом. Затем в Supabase SQL Editor под контролем владельца:

```sql
update public.profiles set role = 'admin' where id = 'USER_UUID';
```

Не добавляйте публичный endpoint повышения роли.

## 14. Проверьте первый ролик

1. Зарегистрируйтесь и подтвердите email.
2. Создайте проект/идеи/сценарий.
3. Сгенерируйте голос.
4. Загрузите собственный тестовый PNG и подтвердите права.
5. Создайте сцены/субтитры и отправьте render.
6. Следите за job progress, откройте signed preview и скачайте ZIP.
7. Проверьте MP4 через `ffprobe`.

## 15. Разверните web в Sites

Сохраните проверенную версию Sites, добавьте public/server environment variables и выполните новый deployment. Preview и Production должны использовать разные Supabase projects или отдельные безопасные данные.

## 16. Разверните worker

Создайте Docker service в Railway/Render/Fly.io с `render-worker/Dockerfile`, минимум 2 vCPU/2 GB RAM, достаточным `/tmp`, restart policy и health `/health`.

## 17. Добавьте переменные

Сверьтесь с `.env.example`. Публичны только Supabase URL и publishable key. Остальные — encrypted secrets web/worker.

## 18. Используйте с iPhone

Откройте HTTPS-сайт в Safari. Загружайте файлы через Files/Photos, редактируйте сценарий и закрывайте вкладку во время render — worker продолжит задачу.

## 19. Добавьте на главный экран iPhone

Safari → Поделиться → «На экран “Домой”» → Добавить. Приложение откроется standalone с safe-area.

## 20. Безопасно обновляйте

Создайте feature branch, обновите зависимости небольшими группами, выполните миграции сначала на staging, запустите все проверки, сохраните backup DB/Storage policies и только затем deploy. Rollback приложения не должен откатывать уже применённую destructive migration.
