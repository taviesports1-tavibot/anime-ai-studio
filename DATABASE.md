# База данных

Источник истины: каталог `supabase/migrations/`.

Миграции создают 30 RLS-таблиц, enums, tenant-safe foreign keys, cascades, индексы, `updated_at` triggers, профиль после signup, начальные cost limits, 15 системных templates и 6 private Storage buckets. Очередь BullMQ находится в отдельном Redis; таблица `render_jobs` остаётся источником истины для статусов и идемпотентности.

Во всех пользовательских таблицах есть `owner_id`. RLS сравнивает его с `(select auth.uid())`; составные foreign keys запрещают связать дочернюю запись с ресурсом другого владельца. Worker использует secret/service role только на сервере и всё равно сверяет owner/project/job в каждом запросе.

Production Supabase project: `zopjhwohddmsxsbxwzth`. Применены `initial`, `production_integrations`, `security_performance_hardening`, `tenant_fk_indexes`. Security Advisor после миграций: 0 замечаний. Performance Advisor показывает только unused indexes, что ожидаемо для пустой базы.

Команды:

```bash
supabase start
supabase db reset
supabase db push
```

Перед production выполните `supabase db lint` и `supabase/tests/rls_security.sql`. Remote-тест текущей базы вернул `rls_security_ok`, 30 RLS-таблиц и 6 private buckets.
