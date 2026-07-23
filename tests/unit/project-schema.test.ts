import { describe, expect, it } from "vitest";
import { projectBriefSchema } from "@/lib/domain/project";

const valid = {
  animeTitle: "Оригинальная история",
  topic: "Развитие героя",
  characters: "",
  format: "разбор персонажа",
  mood: "драматичное",
  durationSeconds: 60,
  platform: "YouTube Shorts",
  language: "Русский",
  spoilerLevel: "без спойлеров",
  ageRating: "12+",
  instructions: "",
};

describe("projectBriefSchema", () => {
  it("принимает корректный бриф", () =>
    expect(projectBriefSchema.parse(valid)).toEqual(valid));
  it("отклоняет неизвестную длительность", () =>
    expect(() =>
      projectBriefSchema.parse({ ...valid, durationSeconds: 120 }),
    ).toThrow());
  it("ограничивает инструкции", () =>
    expect(() =>
      projectBriefSchema.parse({ ...valid, instructions: "x".repeat(1501) }),
    ).toThrow());
});
