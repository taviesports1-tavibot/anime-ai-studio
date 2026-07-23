# Тестирование

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run test:production
npm --prefix render-worker run typecheck
npm --prefix render-worker test
```

E2E:

```bash
npx playwright install chromium
npm run test:e2e
```

Локальная E2E-матрица запускается против production-сборки и проверяет desktop Chromium, а также iPhone viewport/touch в Chromium. Для проверки именно Safari/WebKit используйте отдельный CI job с системными зависимостями Playwright и проектом на базе `devices["iPhone 15"]`.

RLS test находится в `supabase/tests/rls_security.sql`; он не создаёт пользовательские данные и откатывает транзакцию. FFmpeg integration test пропускается только если бинарник отсутствует; в CI/worker image он обязателен. Fixture создаётся процедурно из цветного фона/тона и не содержит чужих произведений.
