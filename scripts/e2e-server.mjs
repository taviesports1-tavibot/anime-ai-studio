import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { Readable } from "node:stream";
import worker from "../dist/server/index.js";

const root = resolve("dist/client");
const mimeTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".webmanifest", "application/manifest+json"],
]);

async function assetResponse(request) {
  const pathname = decodeURIComponent(new URL(request.url).pathname);
  const relativePath = normalize(pathname)
    .replace(/^(\.\.(\/|\\|$))+/, "")
    .replace(/^[/\\]+/, "");
  const filePath = join(root, relativePath);
  if (filePath !== root && !filePath.startsWith(`${root}/`))
    return new Response("Forbidden", { status: 403 });
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return new Response("Not found", { status: 404 });
    return new Response(await readFile(filePath), {
      headers: {
        "content-type":
          mimeTypes.get(extname(filePath)) ?? "application/octet-stream",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

const server = createServer(async (incoming, outgoing) => {
  try {
    const origin = `http://${incoming.headers.host ?? "127.0.0.1:3000"}`;
    const request = new Request(new URL(incoming.url ?? "/", origin), {
      method: incoming.method,
      headers: incoming.headers,
      ...(incoming.method === "GET" || incoming.method === "HEAD"
        ? {}
        : { body: Readable.toWeb(incoming), duplex: "half" }),
    });
    const staticResponse = await assetResponse(request);
    const response =
      staticResponse.status === 404
        ? await worker.fetch(
            request,
            { ASSETS: { fetch: assetResponse } },
            { waitUntil() {}, passThroughOnException() {} },
          )
        : staticResponse;
    outgoing.writeHead(
      response.status,
      Object.fromEntries(response.headers.entries()),
    );
    if (!response.body) {
      outgoing.end();
      return;
    }
    Readable.fromWeb(response.body).pipe(outgoing);
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Unknown E2E server error",
    );
    outgoing.writeHead(500).end("Internal test server error");
  }
});

server.listen(3000, "127.0.0.1", () =>
  console.log("E2E production server ready"),
);
