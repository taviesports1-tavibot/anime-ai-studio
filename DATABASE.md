# База данных

Источник истины: `supabase/migrations/202607230001_initial.sql`.

Миграция создаёт все 30 требуемых таблиц, enums, foreign keys, cascades, индексы, `updated_at` triggers, профиль после signup, начальные cost limits, 15 системных templates, private Storage buckets и durable queue `render_jobs`.

Во всех пользовательских таблицах есть `owner_id`. RLS сравнивает его с `auth.uid()`. Дочерние строки денормализуют owner для простых и проверяемых policies. Worker использует service role только на сервере и всё равно сверяет owner/project/job.

Команды:

```bash
supabase start
supabase db reset
supabase db push
```

Перед production выполните `supabase db lint` и RLS integration tests двумя разными пользователями.
