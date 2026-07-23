import { afterEach, describe, expect, it, vi } from "vitest";
import { enqueueRenderMessage } from "@/lib/queue/worker";

const message = {
  renderJobId: "11111111-1111-4111-8111-111111111111",
  ownerId: "22222222-2222-4222-8222-222222222222",
  projectId: "33333333-3333-4333-8333-333333333333",
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("worker enqueue client", () => {
  it("передаёт job только через защищённый HTTPS endpoint", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("WORKER_API_URL", "https://worker.example");
    vi.stubEnv(
      "WORKER_SHARED_SECRET",
      "test-secret-at-least-32-characters-long",
    );
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ accepted: true, jobId: message.renderJobId }),
          { status: 202, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(enqueueRenderMessage(message)).resolves.toEqual({
      accepted: true,
      jobId: message.renderJobId,
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[0].toString()).toBe(
      "https://worker.example/internal/enqueue",
    );
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual(
      expect.objectContaining({
        authorization: "Bearer test-secret-at-least-32-characters-long",
      }),
    );
  });

  it("отклоняет HTTP worker URL в production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("WORKER_API_URL", "http://worker.example");
    vi.stubEnv(
      "WORKER_SHARED_SECRET",
      "test-secret-at-least-32-characters-long",
    );
    await expect(enqueueRenderMessage(message)).rejects.toThrow("HTTPS");
  });
});
