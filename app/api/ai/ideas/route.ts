import { NextResponse } from "next/server";
import { projectBriefSchema } from "@/lib/domain/project";
import { apiError, requestId } from "@/lib/http/api";
import { getLLMProvider } from "@/lib/providers";
import { consumeRateLimit } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  const id = requestId(request);
  const rate = consumeRateLimit(`ideas:${request.headers.get("x-forwarded-for") ?? "local"}`, 10, 60_000);
  if (!rate.allowed) return NextResponse.json({ error: "Слишком много запросов. Попробуйте позже.", requestId: id, retryable: true, charged: false }, { status: 429, headers: { "retry-after": `${rate.retryAfterSeconds}` } });
  try {
    const brief = projectBriefSchema.parse(await request.json());
    const provider = getLLMProvider();
    const ideas = await provider.generateIdeas(brief);
    return NextResponse.json({ ideas, provider: provider.name, requestId: id });
  } catch (reason) { return apiError(reason, id); }
}
