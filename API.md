# API

Все mutation endpoints принимают JSON, требуют `Content-Type: application/json`, server-side auth и request ID. Ошибка имеет форму:

```json
{"error":"Понятное сообщение","requestId":"uuid","retryable":true,"charged":false}
```

| Метод | Маршрут | Назначение |
|---|---|---|
| POST | `/api/ai/ideas` | 5 структурированных идей |
| POST | `/api/ai/script` | Оригинальный сценарий + claims |
| GET/POST | `/api/projects` | История/создание проекта |
| POST | `/api/media/upload-url` | Signed direct upload после подтверждения прав |
| POST | `/api/render` | Идемпотентная постановка render job |
| GET/DELETE | `/api/render/:jobId` | Статус/отмена |
| POST | `/api/render/:jobId/retry` | Безопасный повтор новой job |
| GET | `/api/health` | Web/provider configuration health |

Схемы находятся рядом с маршрутами и в `lib/domain`. Прямой внешний AI-вызов из React запрещён.
