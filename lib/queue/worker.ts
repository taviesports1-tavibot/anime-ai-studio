import { z } from "zod";

const enqueueResponseSchema = z.object({
  accepted: z.literal(true),
  jobId: z.string().uuid(),
});

type RenderMessage = {
  renderJobId: string;
  ownerId: string;
  projectId: string;
};

export async function enqueueRenderMessage(message: RenderMessage) {
  const workerApiUrl = process.env.WORKER_API_URL;
  const sharedSecret = process.env.WORKER_SHARED_SECRET;
  if (!workerApiUrl || !sharedSecret) {
    throw new Error(
      "Worker не настроен. Добавьте WORKER_API_URL и WORKER_SHARED_SECRET.",
    );
  }

  const endpoint = new URL("/internal/enqueue", workerApiUrl);
  if (process.env.NODE_ENV === "production" && endpoint.protocol !== "https:") {
    throw new Error("WORKER_API_URL должен использовать HTTPS в production.");
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: `Bearer ${sharedSecret}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(message),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        "Worker отклонил запрос: проверьте WORKER_SHARED_SECRET.",
      );
    }
    if (response.status === 404) {
      throw new Error("Worker не нашёл задачу рендера.");
    }
    throw new Error("Worker временно недоступен. Попробуйте повторить позже.");
  }
  return enqueueResponseSchema.parse(await response.json());
}
