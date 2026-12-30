import { start } from "./server.js";
// Only pool initialization is reused between invocations. No session affinity.
export function makeGateway(database) {
  let instance;
  return {
    async close() {
      if (instance) await (await instance).close();
    },
    async fetch(request) {
      const url = new URL(request.url);
      const route =
        url.pathname === "/api/gateway"
          ? url.searchParams.get("operation")
          : url.pathname.split("/").pop();
      if (
        !/^(info|login|me|save|dashboard|review|control|signal|admin-login)$/.test(
          route,
        )
      )
        return new Response(null, { status: 404 });
      if (!["GET", "POST"].includes(request.method))
        return new Response(null, { status: 405 });
      url.searchParams.delete("operation");
      try {
        const body =
          request.method === "POST" ? await request.text() : undefined;
        if (body && Buffer.byteLength(body) > 2500000)
          return Response.json({ error: "Request too large" }, { status: 413 });
        instance ??= start({ serverless: true, database }).catch((e) => {
          instance = null;
          throw e;
        });
        const app = await instance;
        const headers = {};
        for (const h of ["cookie", "origin", "content-type"])
          if (request.headers.has(h)) headers[h] = request.headers.get(h);
        const ip =
          request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() ||
          "127.0.0.1";
        const r = await app.inject({
          method: request.method,
          url: "/api/" + route + url.search,
          headers,
          payload: body,
          remoteAddress: ip,
        });
        const responseHeaders = new Headers({
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "private, no-store",
        });
        const cookie = r.headers["set-cookie"];
        if (cookie)
          for (const value of [cookie].flat())
            responseHeaders.append("Set-Cookie", value);
        return new Response(r.body, {
          status: r.statusCode,
          headers: responseHeaders,
        });
      } catch (e) {
        console.error("Exam function", e.name, e.code);
        return Response.json(
          { error: "Exam service unavailable" },
          { status: 503 },
        );
      }
    },
  };
}
