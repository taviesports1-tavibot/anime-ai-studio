import { NextResponse } from "next/server";
import { z } from "zod";
import { ideaSchema, projectBriefSchema } from "@/lib/domain/project";
import { apiError, requestId } from "@/lib/http/api";
import { getLLMProvider } from "@/lib/providers";
import { consumeRateLimit } from "@/lib/security/rate-limit";

const bodySchema = z.object({ brief: projectBriefSchema, idea: ideaSchema });

export async function POST(request: Request) {
  const id = requestId(request);
  const rate = consumeRateLimit(`script:${request.headers.get("x-forwarded-for") ?? "local"}`, 8, 60_000);
  if (!rate.allowed) return NextResponse.json({ error: "Лимит генерации временно исчерпан.", requestId: id, retryable: true, charged: false }, { status: 429 });
  try {
    const { brief, idea } = bodySchema.parse(await request.json());
    const provider = getLLMProvider();
    const script = await provider.generateScript(brief, idea);
    return NextResponse.json({ script, provider: provider.name, requestId: id });
  } catch (reason) { return apiError(reason, id); }
}
