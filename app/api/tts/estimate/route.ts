import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, requestId } from "@/lib/http/api";
import { ElevenLabsTTSProvider } from "@/lib/providers/elevenlabs-tts";

const requestSchema = z.object({
  text: z.string().min(1).max(12000), voiceId: z.string().min(1).max(120),
  style: z.string().min(1).max(40), speed: z.number().min(0.75).max(1.25), stability: z.number().min(0).max(1),
});

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const body = requestSchema.parse(await request.json());
    const key = process.env.ELEVENLABS_API_KEY;
    const estimate = key
      ? await new ElevenLabsTTSProvider(key).estimate(body)
      : { currency: "USD" as const, amount: null, isEstimate: true, basis: "TTS provider не настроен" };
    return NextResponse.json({ estimate, requestId: id });
  } catch (reason) { return apiError(reason, id); }
}
