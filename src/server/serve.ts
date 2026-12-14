// Minimal Node HTTP adapter for a Hono app (no @hono/node-server dependency):
// converts Node's IncomingMessage/ServerResponse into standard fetch objects.
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer } from "node:http";
import type { Hono } from "hono";

type ServeOptions = { port: number; app: Hono<any>; storageBinding: unknown };

function toRequest(req: IncomingMessage, bodyText: string | null): Request {
  const host = req.headers.host ?? `localhost`;
  const proto = req.socket.encrypted ? "https" : "http";
  const url = new URL(req.url ?? "/", `${proto}://${host}`);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v === undefined) continue;
    for (const item of Array.isArray(v) ? v : [v]) headers.append(k, item);
  }
  const method = req.method ?? "GET";
  const hasBody = method !== "GET" && method !== "HEAD";
  const init: RequestInit = {
    method,
    headers,
    ...(hasBody && bodyText !== null ? { body: bodyText } : {}),
  } as RequestInit;
  return new Request(url, init);
}

export function serve({ port, app, storageBinding }: ServeOptions): void {
  createServer(async (req, res) => {
    try {
      const needsBody = req.method !== "GET" && req.method !== "HEAD";
      const bodyText = needsBody
        ? await new Promise<string>((resolve, reject) => {
            let buf = "";
            req.setEncoding("utf8");
            req.on("data", (c) => (buf += c));
            req.on("end", () => resolve(buf));
            req.on("error", reject);
          })
        : null;
      const request = toRequest(req, bodyText);
      const response = await app.fetch(request, {
        CLAWNIFY_TOKEN: process.env.CLAWNIFY_TOKEN,
        STORAGE: storageBinding,
      });
      const out: Buffer[] = [];
      if (response.body) {
        const reader = response.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          out.push(Buffer.from(value));
        }
      }
      res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
      res.end(out.length ? Buffer.concat(out) : undefined);
    } catch (err) {
      console.error(err);
      res.writeHead(500, { "content-type": "text/plain" });
      res.end("Internal server error");
    }
  }).listen(port);
}
