import { parse, serialize } from "cookie";
import { start } from "./server.js";
const response = (body, status, headers = {}) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", ...headers },
  });
export function makeGateway(database) {
  let instance;
  return {
    async close() {
      if (instance) await (await instance).close();
    },
    async fetch(request) {
      const url = new URL(request.url);
      const method = request.method;
      const path = url.pathname;
      let stage = "request";
      try {
        if (
          !/^\/api\/(info|login|me|save|dashboard|roster|review|export|control|monitor|signal|admin-login)$/.test(
            path,
          )
        )
          return response({ error: "Unknown route" }, 404);
        const host = request.headers.get("host") || url.host;
        const secure = !!process.env.VERCEL || url.protocol === "https:";
        const origin =
          process.env.ORIGIN?.trim().replace(/\/$/, "") ||
          (secure ? "https://" : "http://") + host;
        let body;
        if (method === "POST") {
          if (
            request.headers.get("origin") !== origin ||
            request.headers.get("content-type")?.split(";")[0] !==
              "application/json"
          )
            return response(
              { error: "Invalid site origin or request format" },
              403,
            );
          if (Number(request.headers.get("content-length")) > 2500000)
            return response({ error: "Request too large" }, 413);
          const text = await request.text();
          if (Buffer.byteLength(text) > 2500000)
            return response({ error: "Request too large" }, 413);
          try {
            body = JSON.parse(text);
          } catch {}
          if (!body || typeof body !== "object" || Array.isArray(body))
            return response({ error: "Invalid request" }, 400);
        }
        stage = "initialization";
        instance ??= start({ database }).catch((e) => {
          instance = null;
          throw e;
        });
        const handler = (await instance).routes.get(method + " " + path);
        if (!handler) return response({ error: "Method not allowed" }, 405);
        stage = "action";
        const req = {
          body,
          cookies: parse(request.headers.get("cookie") || ""),
          query: Object.fromEntries(url.searchParams),
          ip:
            request.headers
              .get("x-vercel-forwarded-for")
              ?.split(",")[0]
              .trim() || "127.0.0.1",
        };
        const headers = {};
        const result = await handler(req, {
          secure,
          setCookie(name, value, options) {
            headers["Set-Cookie"] = serialize(name, value, options);
          },
        });
        return response(result, 200, headers);
      } catch (e) {
        if (stage === "action" && e.statusCode >= 400 && e.statusCode < 500)
          return response({ error: e.message }, e.statusCode);
        console.error(
          "Exam API",
          stage,
          path,
          e.name,
          e.code || e.statusCode || "unknown",
        );
        return response(
          { error: "Exam service unavailable. Please retry shortly." },
          503,
        );
      }
    },
  };
}
