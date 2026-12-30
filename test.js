import { makeGateway } from "./gateway.js";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import assert from "node:assert/strict";

import { randomBytes } from "node:crypto";
import { chromium } from "playwright-core";
import { MongoClient } from "mongodb";
const connected = process.argv.includes("--connected");
const database = connected
  ? "albab_test_" + randomBytes(10).toString("hex")
  : undefined;
const db = connected
  ? null
  : await MongoMemoryReplSet.create({
      binary: { version: "8.3.16" },
      replSet: { count: 1 },
    });
const origin = "http://localhost:4197",
  code = randomBytes(5).toString("hex").slice(0, 5),
  password = randomBytes(20).toString("hex");
Object.assign(process.env, {
  ...(db ? { MONGO_URI: db.getUri("test") } : {}),
  ADMIN_PASSWORD: password,
  EXAM_CODE: code,

  ORIGIN: origin,
  PORT: "4197",
});

const seed = await MongoClient.connect(
  process.env.MONGO_URI || process.env.MONGODB_URI,
);
const roster = Object.fromEntries(
  Array.from({ length: 45 }, (_, i) => [String(i + 1), "Test " + (i + 1)]),
);
roster.BROWSER = "Mobile student";
await seed
  .db(database)
  .collection("rosters")
  .insertOne({
    _id: JSON.parse(readFileSync("paper.json")).id,
    candidates: roster,
  });
await seed.close();
// Two independently initialized functions share only MongoDB.
const workers = [makeGateway(database), makeGateway(database)];
let turn = 0;
async function send(path, init) {
  const url = new URL(path, origin);
  url.searchParams.set("operation", url.pathname.slice(5));
  url.pathname = "/api/gateway";
  return workers[turn++ % workers.length].fetch(new Request(url, init));
}
const app = createServer(async (req, res) => {
  try {
    if (!req.url.startsWith("/api/")) {
      const file =
        req.url === "/" || req.url === "/admin" ? "/index.html" : req.url;
      if (!/^\/(index.html|assets\/[a-zA-Z0-9_-]+\.(js|css))$/.test(file)) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.setHeader(
        "Content-Type",
        file.endsWith(".js")
          ? "text/javascript"
          : file.endsWith(".css")
            ? "text/css"
            : "text/html",
      );
      res.end(readFileSync("dist" + file));
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const r = await send(req.url, {
      method: req.method,
      headers: req.headers,
      body: chunks.length ? Buffer.concat(chunks) : undefined,
    });
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(await r.text());
  } catch (e) {
    console.error(e.name);
    res.writeHead(500);
    res.end();
  }
});
app.listen(4197, "127.0.0.1");
await once(app, "listening");
let browser;
try {
  const call = async (
    path,
    payload,
    cookie = "",
    status = 200,
    ip = "127.0.0.1",
  ) => {
    const r = await send("/api/" + path, {
      method: payload ? "POST" : "GET",
      body: payload ? JSON.stringify(payload) : undefined,
      headers: {
        origin,
        cookie,
        "content-type": "application/json",
        "x-vercel-forwarded-for": ip,
      },
    });
    assert.equal(
      r.status,
      status,
      path + " " + (r.status !== status ? (await r.text()).slice(0, 120) : ""),
    );
    return {
      ...(await r.json()),
      cookie: r.headers.get("set-cookie")?.split(";")[0],
    };
  };
  const login = async (i) =>
    (
      await call(
        "login",
        { name: "Test " + i, reg: String(i), code },
        "",
        200,
        "10.0.0." + i,
      )
    ).cookie;
  await call("info");
  await call("info");
  for (let i = 1; i <= 15; i++)
    await call(
      "admin-login",
      { password: "wrong" },
      "",
      i === 15 ? 429 : 403,
      "192.0.2.5",
    );
  console.log("PASS distributed admin rate limit");
  await call("login", { reg: "UNKNOWN", code }, "", 403);
  await call("login", { reg: "1", code: "incorrect" }, "", 403);
  const slots = Array.from({ length: 45 }, (_, i) => i + 1);
  const students = await Promise.all(slots.map(login));
  const first = students[0];
  assert.equal((await call("me", null, first)).questions, undefined);
  await call("control", { action: "start" }, first, 403);
  let admin = (
    await call("admin-login", {
      password,
    })
  ).cookie;
  const control = (action, reg) => call("control", { action, reg }, admin);
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(14000);
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(origin);
  await page.waitForSelector("input");
  await page.screenshot({ path: ".local/preview.png" });
  for (const [name, v] of Object.entries({
    reg: " browser ",
    code,
  }))
    await page.fill("[name=" + name + "]", v);
  assert.equal(await page.locator("input").count(), 2);
  await page.click(".wide");
  await page.getByText("Before you begin").waitFor();
  await page.getByText("Mobile student", { exact: false }).first().waitFor();
  assert.equal((await call("me", null, first)).student.name, "Test 1");
  console.log("PASS private roster and shared code");
  await control("start");
  await page.getByText("Start exam").click();
  await page.fill("textarea", "A saved draft");
  await page.getByText("Next question").tap();
  await page.locator("nav button").first().tap();
  assert.equal(await page.inputValue("textarea"), "A saved draft");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({ path: ".local/writing.png" });
  console.log("PASS mobile touch navigation");

  const panel = await browser.newPage();
  panel.setDefaultTimeout(24000);
  await panel.goto(origin + "/admin");
  await panel.fill("[name=password]", password);
  assert.equal(await panel.locator("input").count(), 1);
  await panel.click(".wide");
  await panel.getByText("Camera off").waitFor();
  await call("dashboard", null, admin, 403);
  admin =
    "admin=" +
    (await panel.context().cookies()).find((c) => c.name === "admin").value;
  console.log("PASS password-only admin login, previous session revoked");
  await panel.getByText("Camera off").click();
  await panel.getByRole("button", { name: "View", exact: true }).click();
  await panel.getByText("BROWSER · Live").waitFor();
  await panel.getByText("Stop viewing").click();
  await panel.getByText("Camera on").click();
  console.log("PASS admin and live video with simulated camera");
  await Promise.all(students.map((c) => call("save", { action: "begin" }, c)));
  let now = Date.now();
  await Promise.all(
    students.map((c) =>
      call("save", { events: [{ n: 1, q: 0, text: "first", t: now }] }, c),
    ),
  );
  console.log("45 simultaneous saves in", Date.now() - now, "ms");
  for (let n = 2; n <= 5; n++) {
    let a = (
      await call(
        "save",
        { events: [{ n, t: Date.now(), kind: "leave" }] },
        first,
      )
    ).student;
    assert.equal(a.locked, n >= 4);
    if (n === 4) await control("unlock", "1");
  }
  await call(
    "save",
    { events: [{ n: 6, t: Date.now(), q: 0, text: "locked" }] },
    first,
    409,
  );
  const fresh = await login(2);
  assert.equal((await call("me", null, fresh)).pending, true);
  await workers[0].close();
  workers[0] = makeGateway(database);
  console.log("Replaced one warm function before transfer");
  await control("transfer", "2");
  await call("me", null, students[1], 401);
  assert.equal((await call("me", null, fresh)).student.answers[0], "first");
  const samples = [];
  for (let round = 2; round <= 4; round++) {
    const started = Date.now();
    await Promise.all(
      students.slice(3).map(async (c, index) => {
        const text = ("Paragraph " + index + " ").repeat(420) + round;
        const response = await fetch(origin + "/api/save", {
          method: "POST",
          headers: { cookie: c, origin, "Content-Type": "application/json" },
          body: JSON.stringify({
            compact: true,
            events: [{ n: round, t: Date.now(), text, q: 0 }],
          }),
        });
        const ack = await response.json();
        assert.equal(ack.student.revision, round);
        assert.equal(ack.student.answers, undefined);
        samples.push(Date.now() - started);
      }),
    );
    await page.waitForTimeout(Math.max(0, 5000 - (Date.now() - started)));
  }
  samples.sort((a, b) => a - b);
  console.log(
    "HTTP saves",
    samples.length,
    "p50",
    samples[63],
    "p95",
    samples[119],
    "max",
    samples.at(-1),
  );
  assert.equal(
    (await call("me", null, students[4])).student.answers[0],
    "Paragraph 1 ".repeat(420) + "4",
  );
  page.on("request", (r) => {
    if (r.url().endsWith("/save"))
      console.log(
        "browser revision times",
        r.postDataJSON().events.map((e) => [e.n, e.t]),
      );
  });
  page.on("response", async (r) => {
    if (r.url().endsWith("/save")) {
      try {
        const d = await r.json();
        console.log("ack", d.student?.revision, d.end, r.status());
      } catch {}
    }
  });

  await call("save", { action: "submit" }, students[5]);
  await call(
    "save",
    { events: [{ n: 5, t: Date.now(), q: 0, text: "late" }] },
    students[5],
    409,
  );
  await page.reload();
  await page.getByText("Resume exam").click();
  await page.waitForSelector("textarea");
  assert.equal(await page.inputValue("textarea"), "A saved draft");
  await page.waitForTimeout(1600);
  await page.context().setOffline(true);
  await page.fill("textarea", "Offline before");
  const before = Date.now();
  await new Promise((r) => setTimeout(r, 160));
  const [closed, race] = await Promise.all([
    control("end"),
    send("/api/save", {
      method: "POST",
      headers: {
        origin,
        cookie: students[6],
        "content-type": "application/json",
      },
      body: JSON.stringify({
        events: [{ q: 0, n: 5, t: before, text: "concurrent" }],
      }),
    }),
  ]);
  assert.ok([200, 409].includes(race.status));
  if (race.status === 409)
    await call(
      "save",
      { events: [{ q: 0, n: 5, t: before, text: "concurrent" }] },
      students[6],
    );
  assert.equal(
    (await call("review?reg=7", null, admin)).answers[0],
    "concurrent",
  );
  console.log("PASS concurrent close and save", closed.end);
  await new Promise((r) => setTimeout(r, 160));
  await page.fill("textarea", "Offline after");
  await page.context().setOffline(false);
  await page.getByText("Exam submitted").waitFor({ timeout: 16000 });
  const result = await call("review?reg=BROWSER", null, admin);
  assert.equal(result.answers[0], "Offline before");
  assert.equal(result.original[0], "A saved draft");
  const batch = {
    events: [
      { n: 2, t: before, q: 0, text: "before" },
      { n: 3, t: Date.now(), q: 0, text: "after" },
    ],
  };
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await call("save", batch, students[2])).student.answers[0],
      "before",
    );
  assert.ok(
    (await call("dashboard", null, admin)).rows.every(
      (a) => a.status === "submitted",
    ),
  );
  console.log(
    "PASS sign-in, start, persistence, lock, transfer, closure, offline cutoff and retry",
  );
} finally {
  await browser?.close();
  app.close();
  await Promise.all(workers.map((w) => w.close()));
  if (db) await db.stop();
  else {
    const c = await MongoClient.connect(
      process.env.MONGO_URI || process.env.MONGODB_URI,
    );
    try {
      const tmp = c.db(database);
      for (const name of ["attempts", "exams", "login_limits", "rosters"])
        await tmp.collection(name).drop();
      console.log("Removed temporary test collections");
    } finally {
      await c.close();
    }
  }
}
