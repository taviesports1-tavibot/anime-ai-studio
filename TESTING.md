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
npm run dev
npm run test:e2e
```

RLS tests требуют локальный Supabase (`supabase start`). FFmpeg integration test пропускается только если бинарник отсутствует; в CI/worker image он обязателен. Fixture создаётся процедурно из цветного фона/тона и не содержит чужих произведений.
