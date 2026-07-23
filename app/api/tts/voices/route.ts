import { NextResponse } from "next/server";
import { requestUser } from "@/lib/auth/request-user";
import { apiError, requestId } from "@/lib/http/api";
import { ElevenLabsTTSProvider } from "@/lib/providers/elevenlabs-tts";

export async function GET(request: Request) {
  const id = requestId(request);
  try {
    await requestUser();
    const key = process.env.ELEVENLABS_API_KEY;
    if (!key) throw new Error("ELEVENLABS_API_KEY не настроен");
    const provider = new ElevenLabsTTSProvider(key);
    const voices = (await provider.listVoices())
      .filter((voice) => isAllowedVoice(voice.category))
      .map((voice) => ({
        id: voice.voice_id,
        name: voice.name,
        category: voice.category ?? "default",
        description: voice.description ?? null,
        previewUrl: voice.preview_url ?? null,
        labels: voice.labels ?? {},
      }));
    return NextResponse.json({
      voices,
      defaultVoiceId: process.env.ELEVENLABS_DEFAULT_VOICE_ID ?? null,
      requestId: id,
    });
  } catch (reason) {
    return apiError(reason, id);
  }
}

function isAllowedVoice(category: string | undefined): boolean {
  const value = category?.toLowerCase() ?? "";
  return !value.includes("cloned") && !value.includes("professional");
}
