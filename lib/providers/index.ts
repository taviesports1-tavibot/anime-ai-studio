import type { LLMProvider } from "@/lib/providers/contracts";
import { MockLLMProvider } from "@/lib/providers/mock-llm";
import { OpenAILLMProvider } from "@/lib/providers/openai-llm";

export function getLLMProvider(): LLMProvider {
  const apiKey = process.env.OPENAI_API_KEY;
  if (apiKey) return new OpenAILLMProvider(apiKey);
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "OPENAI_API_KEY не настроен. Mock-провайдер запрещён в production.",
    );
  }
  return new MockLLMProvider();
}
