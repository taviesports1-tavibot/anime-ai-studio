import { NextResponse } from "next/server";
import { apiError, requestId } from "@/lib/http/api";
import { ElevenLabsTTSProvider } from "@/lib/providers/elevenlabs-tts";
import { voiceRequestSchema } from "@/lib/tts/schema";

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const body = voiceRequestSchema.parse(await request.json());
    const key = process.env.ELEVENLABS_API_KEY;
    const estimate = key
      ? await new ElevenLabsTTSProvider(key).estimate(body)
      : {
          currency: "USD" as const,
          amount: null,
          isEstimate: true,
          basis: "TTS provider не настроен",
        };
    return NextResponse.json({ estimate, requestId: id });
  } catch (reason) {
    return apiError(reason, id);
  }
}
