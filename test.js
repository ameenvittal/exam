import { unzipSync, strFromU8 } from "fflate";
import { makeGateway } from "./gateway.js";
import { spawn } from "node:child_process";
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
roster.UA9999 = "=Sample & <Name>";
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
  return workers[turn++ % workers.length].fetch(new Request(url, init));
}
const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
// Force the actual Next.js process to use the isolated database too.
const testUri = database
  ? uri.replace(/^(mongodb(?:\+srv)?:\/\/[^/?]+)(?:\/[^?]*)?/, "$1/" + database)
  : uri;
if (database && !testUri.includes("/" + database))
  throw Error("Isolation check failed");
const launch = () =>
  spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "4197",
    ],
    {
      env: {
        ...process.env,
        MONGO_URI: testUri,
        MONGODB_URI: testUri,
        TURN_KEY_ID: "",
        TURN_KEY_API_TOKEN: "",
        TURN_SECRET: "",
        TURN_URL: "",
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: "inherit",
    },
  );
let app = launch();
let browser;
try {
  for (let i = 0; i < 100; i++) {
    if (app.exitCode !== null) throw Error("Next.js failed to start");
    try {
      const r = await fetch(origin + "/api/info");
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  const info = await fetch(origin + "/api/info");
  assert.equal(info.status, 200);
  assert.equal((await info.json()).questions, undefined);
  console.log("PASS Next.js production endpoint");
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
  assert.equal(await page.locator("textarea").count(), 1);
  assert.equal(await page.locator("nav button").count(), 0);
  assert.match(
    await page.locator(".prompt").innerText(),
    /4. Develop an Islamic/,
  );
  assert.equal(await page.inputValue("textarea"), "A saved draft");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({ path: ".local/writing.png" });
  for (const type of ["paste", "drop"])
    assert.equal(
      await page
        .locator("textarea")
        .evaluate(
          (el, type) =>
            el.dispatchEvent(
              new Event(type, { bubbles: true, cancelable: true }),
            ),
          type,
        ),
      false,
    );
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.getByText("Return to the exam").waitFor();
  assert.equal(await page.locator("textarea").isVisible(), false);
  await page.waitForTimeout(1700);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  assert.equal(await page.inputValue("textarea"), "A saved draft");
  console.log(
    "PASS mobile single essay layout and simulated focus cover, paste and drop guards",
  );

  const panel = await browser.newPage();
  panel.setDefaultTimeout(24000);
  await panel.goto(origin + "/admin");
  await panel.fill("[name=password]", password);
  assert.equal(await panel.locator("input").count(), 1);
  await panel.click(".wide");
  await panel.getByText("Camera off").waitFor();
  const firstAdmin = admin;
  await call("dashboard", null, firstAdmin);
  admin =
    "admin=" +
    (await panel.context().cookies()).find((c) => c.name === "admin").value;
  await call("dashboard", null, admin);
  const third = (await call("admin-login", { password })).cookie;
  await call("dashboard", null, firstAdmin, 403);
  await call("dashboard", null, admin);
  await call("control", { action: "logout" }, third);
  await call("dashboard", null, third, 403);
  await call("dashboard", null, admin);
  console.log(
    "PASS two simultaneous admins, oldest session eviction and independent logout",
  );
  await panel.getByText("Camera off").click();
  await panel.getByRole("button", { name: "View", exact: true }).click();
  await panel.getByText("BROWSER · Live").waitFor();
  await panel.getByText("Stop viewing").click();
  const peer = await browser.newPage();
  await peer
    .context()
    .addCookies([
      { name: "sid", value: students[44].split("=")[1], url: origin },
    ]);
  await peer.addInitScript(() => {
    const media = navigator.mediaDevices,
      original = media.getUserMedia.bind(media);
    window.grants = 0;
    media.getUserMedia = async (...args) => {
      if (++window.grants === 1)
        throw new DOMException("Test denied", "NotAllowedError");
      window.capture = await original(...args);
      return window.capture;
    };
  });
  await peer.goto(origin);
  await peer.getByText("Enable camera", { exact: true }).click();
  await peer.getByText("Camera permission blocked", { exact: true }).waitFor();
  assert.equal(await peer.locator("textarea").count(), 0);
  await call(
    "save",
    { action: "begin", cameraActive: false },
    students[44],
    409,
  );
  await panel.getByRole("button", { name: "Monitoring" }).click();
  await panel
    .locator(".feedLine")
    .getByText("Camera permission blocked", { exact: true })
    .waitFor();
  await peer.getByText("Retry camera").click();
  await peer.getByText("Start exam").click();
  await peer.waitForSelector("textarea");
  console.log("PASS mandatory camera, denial and retry");
  await panel.waitForFunction(
    () =>
      Array.from(document.querySelectorAll(".tile video")).filter(
        (v) => v.videoWidth > 0 && v.currentTime > 0,
      ).length === 2,
    null,
    { timeout: 35000 },
  );
  const card = panel.locator(".tile").filter({ hasText: "BROWSER" });
  await card.getByText(/Focus lost/).waitFor();
  await card.getByText(/Paste\/drop blocked/).waitFor();
  await card.getByText("0 warnings").waitFor();
  await card.getByText("Signed in", { exact: true }).waitFor();
  assert.match(
    await card.locator("dd").first().innerText(),
    /^\d{1,2}:\d{2}:\d{2}\s[AP]M$/,
  );
  const feed = card.locator("video");
  assert.equal(
    await feed.evaluate((v) => getComputedStyle(v).objectFit),
    "contain",
  );
  assert.ok(
    await card.evaluate(
      (c) =>
        c.querySelector("video").getBoundingClientRect().bottom <=
        c.querySelector(".tileBody").getBoundingClientRect().top + 1,
    ),
  );
  await card.getByText("Enlarge", { exact: true }).click();
  await card.getByText("Shrink", { exact: true }).click();
  await card.getByText("Message", { exact: true }).click();
  await panel.getByLabel("Private message text").fill("Grid reminder");
  await panel.getByText("Send message").click();
  await page.getByText(/Grid reminder/).waitFor();
  const target = (await call("dashboard", null, admin)).rows.find(
    (a) => a.reg === "BROWSER",
  );
  for (const message of ["Second reminder", "Third reminder"])
    await call(
      "control",
      {
        action: "message",
        reg: target.reg,
        attemptId: target.attemptId,
        message,
      },
      admin,
    );
  await page.getByText("Third reminder").waitFor();
  const items = page.locator(".messageItem");
  assert.equal(await items.count(), 3);
  assert.ok(
    await items.evaluateAll((els) =>
      els.every(
        (el, i) =>
          el.scrollWidth <= el.clientWidth &&
          (!i ||
            el.offsetTop >= els[i - 1].offsetTop + els[i - 1].offsetHeight),
      ),
    ),
  );
  await page.getByRole("button", { name: "Close messages" }).tap();
  assert.equal(await items.count(), 0);
  console.log("PASS stacked mobile admin messages and icon dismissal");
  await card.getByText("Review", { exact: true }).click();
  await panel.getByText("Back", { exact: true }).click();
  await panel.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await panel.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await panel.setViewportSize({ width: 1280, height: 800 });
  const stop = once(app, "exit");
  app.kill();
  await stop;
  app = launch();
  await page.waitForTimeout(6000);
  assert.equal(await page.inputValue("textarea"), "A saved draft");
  assert.equal(await page.getByText("Resume exam").count(), 0);
  assert.equal(
    (await panel.request.get(origin + "/api/dashboard")).status(),
    200,
  );
  assert.equal((await page.request.get(origin + "/api/me")).status(), 200);
  assert.ok(await feed.evaluate((v) => v.srcObject?.active));
  console.log(
    "PASS full-frame mobile grid, private message, review and active sessions across server restart",
  );
  await call("monitor", { room: crypto.randomUUID() }, first, 403);
  const otherAdmin = (await call("admin-login", { password })).cookie;
  await call("monitor", { room: crypto.randomUUID() }, otherAdmin, 409);
  await panel.getByText("Attempts", { exact: true }).click();
  await peer.waitForTimeout(5600);
  assert.equal(await peer.evaluate(() => window.capture.active), true);
  await panel.getByRole("button", { name: "Monitoring" }).click();
  await panel.waitForFunction(
    () =>
      Array.from(document.querySelectorAll(".tile video")).filter(
        (v) => v.videoWidth > 0 && v.currentTime > 0,
      ).length === 2,
    null,
    { timeout: 35000 },
  );
  assert.equal(await peer.evaluate(() => window.grants), 2);
  await peer.evaluate(() => window.capture.getVideoTracks()[0].stop());
  await peer.getByText("Camera stopped", { exact: true }).waitFor();
  assert.equal(await peer.locator("textarea").count(), 0);
  await peer.getByText("Retry camera").click();
  await peer.waitForSelector("textarea");
  await panel.getByText("Attempts", { exact: true }).click();
  console.log(
    "PASS capture reused across monitoring visits, camera loss blocks writing and retry restores it",
  );
  await panel.getByText("Camera on").click();
  await peer.waitForFunction(() => !window.capture.active);
  await peer.close();
  console.log(
    "PASS two simultaneous live videos, admin exclusivity and candidate access rejection",
  );
  console.log("PASS admin and live video with simulated camera");
  await Promise.all(students.map((c) => call("save", { action: "begin" }, c)));
  await control("camera");
  const room = crypto.randomUUID();
  await call("monitor", { room }, admin);
  const keys = await Promise.all(
    students.map(async (c, i) => {
      const { view } = await call("me?brief=1", null, c);
      await call(
        "signal",
        {
          role: "student",
          key: view.key,
          description: { type: "offer", sdp: "mock" + i },
        },
        c,
      );
      return view.key;
    }),
  );
  assert.equal(new Set(keys).size, 45);
  const { views } = await call("monitor", { room }, admin);
  assert.equal(views.filter((v) => keys.includes(v.key)).length, 45);
  await call("signal", { role: "student", key: keys[1] }, first, 403);
  await call("monitor", { room, stop: true }, admin);
  await call("signal", { role: "student", key: keys[0] }, first, 403);
  await control("camera");
  console.log("PASS 45 unique grid offers, cross-candidate isolation and stop");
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
  await call("roster", null, first, 403);
  await panel.getByText("Candidate list", { exact: true }).click();
  await panel.getByText("Add candidate").click();
  await panel.getByLabel("Name", { exact: true }).fill("New candidate");
  await panel.getByLabel("Registration code").fill("ua999");
  await panel.getByText("Save candidate").click();
  await panel.getByText("UA999", { exact: true }).waitFor();
  await call(
    "roster",
    {
      action: "edit",
      previous: "UA999",
      original: "New candidate",
      name: "Changed",
      reg: "UA998",
    },
    admin,
  );
  await call(
    "roster",
    { action: "remove", previous: "UA998", original: "Changed", reg: "UA998" },
    admin,
  );
  const edit = {
    action: "edit",
    previous: "1",
    original: "Test 1",
    reg: "1",
    name: "Test One",
  };
  await call("roster", { ...edit, reg: "ZZ" }, admin, 409);
  await call("roster", edit, admin);
  assert.equal((await call("me", null, first)).student.name, "Test One");
  await panel.getByText("Refresh list").click();
  const btn = panel
    .locator(".row")
    .filter({ hasText: "Test One" })
    .getByText("Reset attempt");
  const prior = (await call("dashboard", null, admin)).rows.find(
    (a) => a.reg === "1",
  );
  const reset = {
    action: "reset",
    reg: "1",
    attemptId: prior.attemptId,
    confirmed: true,
  };
  const old = (await call("me", null, first)).student;
  panel.once("dialog", (d) => d.dismiss());
  await btn.click();
  assert.equal((await call("me", null, first)).student.locked, true);
  panel.once("dialog", (d) => d.accept());
  await btn.click();
  await panel
    .locator(".row")
    .filter({ hasText: "Test One" })
    .getByText("Not joined")
    .waitFor();
  await call("me", null, first, 401);
  const again = await login(1);
  const clean = (await call("me", null, again)).student;
  assert.equal(clean.warnings, 0);
  assert.deepEqual(clean.answers, [""]);
  await call("save", { draftId: old.draftId, action: "begin" }, again, 401);
  await call("control", reset, admin, 409);
  console.log(
    "PASS roster, reset cancellation, fresh re-entry and stale session rejection",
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
  await panel.getByText("Attempts", { exact: true }).click();
  const attempts = panel.locator(".row.attempt");
  await panel.getByLabel("Attempt status").selectOption("Submitted");
  await panel.locator(".row.attempt").filter({ hasText: "Test 6" }).waitFor();
  assert.equal(await attempts.count(), 1);
  const fetchDownload = async (button) => {
    const [file] = await Promise.all([
      panel.waitForEvent("download"),
      button.click(),
    ]);
    return {
      name: file.suggestedFilename(),
      data: readFileSync(await file.path()),
    };
  };
  const excel = await fetchDownload(
    panel.getByText("Download Excel (all)", { exact: true }),
  );
  assert.equal(excel.name, "All candidates.xlsx");
  const sheet = strFromU8(unzipSync(excel.data)["xl/worksheets/sheet1.xml"]);
  assert.equal(sheet.match(/<row /g).length, 48);
  assert.ok(
    sheet.includes("Not joined") &&
      sheet.includes("=Sample &amp; &lt;Name&gt;") &&
      !sheet.includes("<f>"),
  );
  assert.ok(
    sheet.includes("Word count") &&
      sheet.includes("Warnings") &&
      sheet.includes("Focus lost"),
  );
  console.log(
    "PASS Excel full roster under active filter, unjoined candidate and escaped text",
  );
  const submittedZip = await fetchDownload(
    panel.getByText("Download ZIP (1)", { exact: true }),
  );
  assert.deepEqual(Object.keys(unzipSync(submittedZip.data)), [
    "6 - Test 6.txt",
  ]);
  await call("export", { ids: [] }, first, 403);
  await panel.getByLabel("Search attempts").fill("browser");
  await panel.getByText("No attempts match these filters.").waitFor();
  await panel.getByLabel("Attempt status").selectOption("Writing");
  await panel.getByLabel("Attempt flags").selectOption("Focus lost");
  const presence = panel.getByRole("group", { name: "Connection status" });
  await presence.getByText("Online", { exact: false }).click();
  assert.equal(await attempts.count(), 1);
  await presence.getByText("Offline", { exact: false }).click();
  assert.equal(await attempts.count(), 0);
  await panel.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await panel.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await panel.getByText("Clear filters").click();
  assert.equal(await attempts.count(), 46);
  await panel.setViewportSize({ width: 1280, height: 800 });
  console.log(
    "PASS combined status, presence, flags, search and mobile filter reset",
  );
  const mobileRow = panel.locator(".attempt").filter({ hasText: "BROWSER" });
  await mobileRow.getByText("Signed in", { exact: true }).waitFor();
  const txt = await fetchDownload(mobileRow.getByText("Download TXT"));
  assert.equal(txt.name, "BROWSER - Mobile student.txt");
  assert.equal(txt.data.toString(), "A saved draft");
  const allFiles = unzipSync(
    (await fetchDownload(panel.getByText("Download ZIP (46)", { exact: true })))
      .data,
  );
  assert.equal(Object.keys(allFiles).length, 46);
  assert.equal(strFromU8(allFiles[txt.name]), "A saved draft");
  console.log(
    "PASS admin-only TXT, filtered and full ZIP with exact answer content",
  );
  await mobileRow.getByText("Message", { exact: true }).click();
  await panel.getByLabel("Private message text").fill("Private reminder");
  await panel.getByText("Send message").click();
  await mobileRow.getByText("Pause", { exact: true }).click();
  await page.getByText("Paused by administrator").waitFor();
  await page.getByText(/Private reminder/).waitFor();
  assert.equal(
    (await call("me", null, students[2])).student.messages.length,
    0,
  );
  await mobileRow.getByText("Resume", { exact: true }).click();
  await page.getByText("Resume exam").click();
  await page.waitForSelector("textarea");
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
  await call("control", reset, admin, 409);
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
  const closedRows = (await call("dashboard", null, admin)).rows;
  const ids = closedRows.map((a) => a.attemptId);
  const clear = { action: "clear", ids, confirmation: "CLEAR " + ids.length };
  await call("control", { ...clear, confirmation: "" }, admin, 400);
  await call("control", clear, students[2], 403);
  await control("reopen");
  await call("control", clear, admin, 409);
  assert.equal(
    (await call("me", null, students[5])).student.status,
    "submitted",
  );
  const reopened = (await call("me", null, students[2])).student;
  assert.equal(reopened.status, "writing");
  assert.equal(reopened.answers[0], "before");
  const pause = {
    action: "pause",
    reg: "3",
    attemptId: closedRows.find((a) => a.reg === "3").attemptId,
  };
  await call("control", pause, admin);
  const paused = await call(
    "save",
    { events: [{ n: 4, t: Date.now(), q: 0, text: "blocked" }] },
    students[2],
  );
  assert.equal(paused.student.answers[0], "before");
  await call("control", { ...pause, action: "resume" }, admin);
  await control("end");
  await call(
    "control",
    { ...reset, attemptId: closedRows.find((a) => a.reg === "1").attemptId },
    admin,
  );
  await call("control", clear, admin, 409);
  const remaining = ids.filter(
    (x) => x !== closedRows.find((a) => a.reg === "1").attemptId,
  );
  await call(
    "control",
    { ...clear, ids: remaining, confirmation: "CLEAR " + remaining.length },
    admin,
  );
  assert.equal((await call("dashboard", null, admin)).rows.length, 0);
  await control("reopen");
  assert.equal(
    (await call("me", null, await login(3))).student.status,
    "ready",
  );
  await control("end");
  const candidate = (await call("dashboard", null, admin)).rows[0];
  const deletion = {
    action: "remove",
    reg: "3",
    previous: "3",
    original: candidate.name,
    attemptId: candidate.attemptId,
  };
  await call("roster", deletion, admin, 400);
  await call(
    "roster",
    { ...deletion, attemptId: "stale", confirmation: "3" },
    admin,
    409,
  );
  await panel.getByText("Candidate list", { exact: true }).click();
  const entry = panel
    .locator(".row")
    .filter({ has: panel.getByText("3", { exact: true }) });
  await entry.getByText("submitted", { exact: true }).waitFor();
  panel.once("dialog", (d) => d.dismiss());
  await entry.getByText("Delete candidate").click();
  assert.equal((await call("dashboard", null, admin)).rows.length, 1);
  panel.once("dialog", (d) => d.accept("3"));
  await entry.getByText("Delete candidate").click();
  await entry.waitFor({ state: "detached" });
  assert.equal((await call("dashboard", null, admin)).rows.length, 0);
  assert.ok(
    !(await call("roster", null, admin)).candidates.some((c) => c.reg === "3"),
  );
  console.log("PASS closed roster deletion, stale confirmation and cancel");
  console.log(
    "PASS timings, private message, pause, reopen, closed reset, guarded bulk clear and re-entry",
  );
  console.log(
    "PASS sign-in, start, persistence, lock, transfer, closure, offline cutoff and retry",
  );
} finally {
  await browser?.close();
  if (app.exitCode === null) {
    app.kill();
    await once(app, "exit");
  }
  await Promise.all(workers.map((w) => w.close()));
  if (db) await db.stop();
  else {
    const c = await MongoClient.connect(
      process.env.MONGO_URI || process.env.MONGODB_URI,
    );
    try {
      const tmp = c.db(database);
      for (const name of [
        "attempts",
        "exams",
        "login_limits",
        "rosters",
        "cameraSignals",
      ])
        await tmp.collection(name).drop();
      console.log("Removed temporary test collections");
    } finally {
      await c.close();
    }
  }
}
