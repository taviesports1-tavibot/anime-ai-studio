# API

Все mutation endpoints принимают JSON, требуют `Content-Type: application/json`, server-side auth и request ID. Ошибка имеет форму:

```json
{
  "error": "Понятное сообщение",
  "requestId": "uuid",
  "retryable": true,
  "charged": false
}
```

| Метод      | Маршрут                    | Назначение                                       |
| ---------- | -------------------------- | ------------------------------------------------ |
| POST       | `/api/ai/ideas`            | 5 структурированных идей                         |
| POST       | `/api/ai/script`           | Оригинальный сценарий + claims                   |
| POST       | `/api/ai/rewrite`          | Идемпотентное переписывание сценария             |
| POST       | `/api/ai/metadata`         | 5 заголовков, описания, hashtags и текст обложки |
| GET        | `/api/tts/voices`          | Доступные стандартные голоса без cloned voices   |
| POST       | `/api/tts/estimate`        | Оценка TTS без выдуманной долларовой цены        |
| POST       | `/api/tts/preview`         | Короткое аудиопредпрослушивание                  |
| POST       | `/api/tts/generate`        | Полная озвучка в private Storage                 |
| GET/POST   | `/api/projects`            | История/создание проекта                         |
| POST       | `/api/media/upload-url`    | Signed direct upload после подтверждения прав    |
| POST       | `/api/render`              | Идемпотентная постановка render job              |
| GET/DELETE | `/api/render/:jobId`       | Статус/отмена                                    |
| POST       | `/api/render/:jobId/retry` | Безопасный повтор новой job                      |
| GET        | `/api/health`              | Безопасный configuration health                  |
| GET        | `/api/health?probe=1`      | Реальные provider/worker probes без секретов     |

Внутренний worker endpoint `POST /internal/enqueue` не является пользовательским API. Он принимает только Bearer `WORKER_SHARED_SECRET`, повторно проверяет `renderJobId`, `ownerId`, `projectId` в PostgreSQL и создаёт BullMQ job с тем же UUID.

Схемы находятся рядом с маршрутами и в `lib/domain`. Прямой внешний AI-вызов из React запрещён.
