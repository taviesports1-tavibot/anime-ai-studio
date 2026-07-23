import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/ai/ideas/route";

describe("POST /api/ai/ideas", () => {
  it("возвращает пять идей через development mock", async () => {
    const response = await POST(
      new Request("http://local/api/ai/ideas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          animeTitle: "Тестовая история",
          topic: "выбор героя",
          characters: "",
          format: "теория",
          mood: "загадочное",
          durationSeconds: 45,
          platform: "TikTok",
          language: "Русский",
          spoilerLevel: "без спойлеров",
          ageRating: "12+",
          instructions: "",
        }),
      }),
    );
    const body = (await response.json()) as {
      ideas: unknown[];
      provider: string;
    };
    expect(response.status).toBe(200);
    expect(body.ideas).toHaveLength(5);
    expect(body.provider).toContain("MOCK");
  });
});
