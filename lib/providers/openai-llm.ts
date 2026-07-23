import OpenAI, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  RateLimitError,
} from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type {
  LLMProvider,
  ProviderResult,
  ProviderUsage,
} from "@/lib/providers/contracts";
import {
  generatedMetadataSchema,
  ideaSchema,
  scriptSchema,
  type GeneratedMetadata,
  type GeneratedScript,
  type Idea,
  type ProjectBrief,
} from "@/lib/domain/project";
import { ProviderError } from "@/lib/providers/errors";

const ideaWithoutIdSchema = ideaSchema.omit({ id: true });
const ideasResponseSchema = z.object({
  ideas: z.array(ideaWithoutIdSchema).length(5),
});
const OPENAI_TIMEOUT_MS = 45_000;

export class OpenAILLMProvider implements LLMProvider {
  readonly name = "OpenAI";
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(apiKey: string, model = process.env.OPENAI_MODEL ?? "gpt-5.6") {
    this.client = new OpenAI({
      apiKey,
      maxRetries: 2,
      timeout: OPENAI_TIMEOUT_MS,
    });
    this.model = model;
  }

  async generateIdeas(
    brief: ProjectBrief,
    idempotencyKey: string,
  ): Promise<ProviderResult<Idea[]>> {
    return this.request(
      ideasResponseSchema,
      "video_ideas",
      "Ты редактор русскоязычных коротких вертикальных видео. Создай ровно 5 оригинальных идей. Не выдумывай факты, не советуй пиратские источники, не предлагай длинные чужие сцены. Риски фактов и авторских прав оцени честно. Не используй ложный кликбейт.",
      JSON.stringify(brief),
      idempotencyKey,
      (parsed) =>
        parsed.ideas.map((idea) => ({ ...idea, id: crypto.randomUUID() })),
    );
  }

  async generateScript(
    brief: ProjectBrief,
    idea: Idea,
    idempotencyKey: string,
  ): Promise<ProviderResult<GeneratedScript>> {
    return this.request(
      scriptSchema,
      "video_script",
      "Напиши оригинальный сценарий вертикального видео: сильный хук на 1–2 секунды, короткое вступление, развитие, кульминация, завершение и честный CTA. Не представляй спорные факты как достоверные. Все сомнительные утверждения внеси в claimsToVerify. Найди повторы и слишком длинные предложения. Не копируй чужие обзоры.",
      JSON.stringify({ brief, idea }),
      idempotencyKey,
      (parsed) => parsed,
    );
  }

  async rewriteScript(
    text: string,
    instruction: string,
    idempotencyKey: string,
  ): Promise<ProviderResult<GeneratedScript>> {
    return this.request(
      scriptSchema,
      "rewritten_script",
      "Перепиши сценарий строго по инструкции. Сохрани оригинальность, структуру короткого видео и честную маркировку спойлеров. Пометь утверждения, которые требуют ручной проверки. Не добавляй неподтверждённые факты.",
      JSON.stringify({ text, instruction }),
      idempotencyKey,
      (parsed) => parsed,
    );
  }

  async generateMetadata(
    brief: ProjectBrief,
    script: GeneratedScript,
    idempotencyKey: string,
  ): Promise<ProviderResult<GeneratedMetadata>> {
    return this.request(
      generatedMetadataSchema,
      "publication_metadata",
      "Создай честный пакет публикации для короткого видео: ровно 5 заголовков, короткое и расширенное описание, хештеги, закреплённый комментарий и короткий текст обложки. Не обещай того, чего нет в сценарии, избегай чрезмерного кликбейта и явно отмечай спойлеры.",
      JSON.stringify({ brief, script }),
      idempotencyKey,
      (parsed) => parsed,
    );
  }

  async healthCheck(): Promise<void> {
    try {
      await this.client.models.retrieve(this.model, {
        timeout: 10_000,
        maxRetries: 0,
      });
    } catch (reason) {
      throw translateOpenAIError(reason);
    }
  }

  private async request<Schema extends z.ZodType, Output>(
    schema: Schema,
    schemaName: string,
    instructions: string,
    input: string,
    idempotencyKey: string,
    map: (parsed: z.output<Schema>) => Output,
  ): Promise<ProviderResult<Output>> {
    try {
      const response = await this.client.responses.parse(
        {
          model: this.model,
          instructions,
          input,
          store: false,
          text: { format: zodTextFormat(schema, schemaName) },
        },
        {
          headers: { "Idempotency-Key": idempotencyKey },
        },
      );
      if (!response.output_parsed) {
        throw new ProviderError(
          "OpenAI не вернул структурированный результат. Повторите запрос.",
          "OPENAI_INVALID_RESPONSE",
          502,
          true,
        );
      }
      return {
        data: map(schema.parse(response.output_parsed)),
        usage: usageFromResponse(response, this.model),
      };
    } catch (reason) {
      if (reason instanceof ProviderError) throw reason;
      throw translateOpenAIError(reason);
    }
  }
}

function usageFromResponse(
  response: {
    id: string;
    usage?: { input_tokens: number; output_tokens: number } | null;
  },
  model: string,
): ProviderUsage {
  return {
    inputUnits: response.usage?.input_tokens ?? null,
    outputUnits: response.usage?.output_tokens ?? null,
    actualCostUsd: null,
    providerRequestId: response.id,
    model,
  };
}

function translateOpenAIError(reason: unknown): ProviderError {
  if (reason instanceof RateLimitError) {
    return new ProviderError(
      "OpenAI временно ограничил количество запросов. Повторите позже.",
      "OPENAI_RATE_LIMIT",
      429,
      true,
    );
  }
  if (reason instanceof APIConnectionTimeoutError) {
    return new ProviderError(
      "OpenAI не ответил вовремя. Деньги за незавершённый запрос не подтверждены.",
      "OPENAI_TIMEOUT",
      504,
      true,
    );
  }
  if (reason instanceof APIConnectionError) {
    return new ProviderError(
      "Не удалось связаться с OpenAI. Повторите запрос позже.",
      "OPENAI_UNAVAILABLE",
      503,
      true,
    );
  }
  if (reason instanceof APIError) {
    const retryable =
      reason.status === 408 ||
      reason.status === 409 ||
      reason.status === 429 ||
      (reason.status ?? 0) >= 500;
    const message =
      reason.status === 401
        ? "Ключ OpenAI недействителен или отозван."
        : reason.status === 403
          ? "У ключа OpenAI нет доступа к выбранной модели."
          : retryable
            ? "OpenAI временно недоступен. Повторите запрос позже."
            : "OpenAI отклонил запрос. Проверьте настройки модели.";
    return new ProviderError(
      message,
      `OPENAI_${reason.status ?? "ERROR"}`,
      reason.status ?? 502,
      retryable,
    );
  }
  return new ProviderError(
    "Ошибка OpenAI. Повторите запрос позже.",
    "OPENAI_ERROR",
    502,
    true,
  );
}
