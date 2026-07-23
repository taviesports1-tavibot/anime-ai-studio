import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { LLMProvider } from "@/lib/providers/contracts";
import { ideaSchema, scriptSchema, type GeneratedScript, type Idea, type ProjectBrief } from "@/lib/domain/project";

const ideasResponseSchema = z.object({ ideas: z.array(ideaSchema).length(5) });

export class OpenAILLMProvider implements LLMProvider {
  readonly name = "OpenAI";
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(apiKey: string, model = process.env.OPENAI_MODEL ?? "gpt-5.6") {
    this.client = new OpenAI({ apiKey });
    this.model = model;
  }

  async generateIdeas(brief: ProjectBrief): Promise<Idea[]> {
    const completion = await this.client.chat.completions.parse({
      model: this.model,
      messages: [
        { role: "system", content: "Ты редактор русскоязычных коротких видео. Создай ровно 5 оригинальных идей. Не выдумывай факты, не советуй пиратские источники, не предлагай длинные чужие сцены. Риски оцени честно." },
        { role: "user", content: JSON.stringify(brief) },
      ],
      response_format: zodResponseFormat(ideasResponseSchema, "video_ideas"),
    });
    const parsed = completion.choices[0]?.message.parsed;
    if (!parsed) throw new Error("Провайдер не вернул структурированные идеи");
    return parsed.ideas;
  }

  async generateScript(brief: ProjectBrief, idea: Idea): Promise<GeneratedScript> {
    const completion = await this.client.chat.completions.parse({
      model: this.model,
      messages: [
        { role: "system", content: "Напиши оригинальный сценарий вертикального видео: хук 1–2 секунды, вступление, развитие, кульминация, завершение и честный CTA. Не представляй спорные факты как достоверные. Все сомнительные утверждения внеси в claimsToVerify. Не копируй обзоры." },
        { role: "user", content: JSON.stringify({ brief, idea }) },
      ],
      response_format: zodResponseFormat(scriptSchema, "video_script"),
    });
    const parsed = completion.choices[0]?.message.parsed;
    if (!parsed) throw new Error("Провайдер не вернул структурированный сценарий");
    return parsed;
  }

  async rewriteScript(text: string, instruction: string): Promise<GeneratedScript> {
    const completion = await this.client.chat.completions.parse({
      model: this.model,
      messages: [
        { role: "system", content: "Перепиши сценарий по инструкции. Сохрани оригинальность и пометь утверждения, которые требуют проверки." },
        { role: "user", content: JSON.stringify({ text, instruction }) },
      ],
      response_format: zodResponseFormat(scriptSchema, "rewritten_script"),
    });
    const parsed = completion.choices[0]?.message.parsed;
    if (!parsed) throw new Error("Провайдер не вернул результат");
    return parsed;
  }
}
