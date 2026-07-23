import { describe, expect, it } from "vitest";
import { safeStorageName, uploadRequestSchema } from "@/lib/security/uploads";

describe("upload security", () => {
  it("генерирует серверное имя", () =>
    expect(safeStorageName("../../опасное имя.PNG")).toMatch(
      /^[0-9a-f-]+\.png$/u,
    ));
  it("отклоняет исполняемый файл", () =>
    expect(() => safeStorageName("video.exe")).toThrow());
  it("требует буквальное подтверждение прав", () =>
    expect(() =>
      uploadRequestSchema.parse({
        projectId: crypto.randomUUID(),
        fileName: "photo.png",
        mimeType: "image/png",
        sizeBytes: 42,
        rightsConfirmed: false,
        source: "собственный файл",
        licenseType: "own",
      }),
    ).toThrow());
});
