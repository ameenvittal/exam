import { cloudflareIce } from "./relay.js";
import { MongoClient, ObjectId } from "mongodb";

import {
  randomBytes,
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { readFileSync } from "node:fs";

const token = () => randomBytes(32).toString("hex");
const hash = (x) => createHash("sha256").update(String(x)).digest("hex");
const equal = (x, y) =>
  timingSafeEqual(Buffer.from(hash(x)), Buffer.from(hash(y)));
function check(ok, msg = "Access denied", status = 403) {
  if (!ok) throw Object.assign(new Error(msg), { statusCode: status });
}
export async function start({ database } = {}) {
  const {
    MONGO_URI = process.env.MONGODB_URI,
    ADMIN_PASSWORD,

    EXAM_CODE,
    TURN_KEY_ID,
    TURN_KEY_API_TOKEN,
    TURN_URL,
    TURN_SECRET,
  } = process.env;
  const missing = [
    !MONGO_URI && "MONGODB_URI",
    !(ADMIN_PASSWORD?.length >= 16) && "ADMIN_PASSWORD (16+ characters)",
    !(EXAM_CODE?.length >= 5) && "EXAM_CODE (5+ characters)",
  ].filter(Boolean);
  if (missing.length) {
    console.error("Missing or invalid configuration", missing.join(", "));
    throw Error("Invalid configuration");
  }
  const raw = readFileSync("paper.json", "utf8"),
    { id, title, instructions, questions } = JSON.parse(raw);
  check(/^[\w-]+$/.test(id) && questions.length > 0 && questions.length <= 50);
  const mongo = await new MongoClient(MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 12,
    maxIdleTimeMS: 30000,
    waitQueueTimeoutMS: 6000,
    maxConnecting: 5,
  }).connect();
  try {
    const db = mongo.db(database),
      exams = db.collection("exams"),
      attempts = db.collection("attempts");
    await attempts.createIndex({ exam: 1, reg: 1 }, { unique: true });
    await attempts.createIndex({ exam: 1, status: 1 });
    const initial = await exams.findOneAndUpdate(
      { _id: id },
      {
        $setOnInsert: {
          phase: "waiting",
          camera: false,
          paper: hash(raw),
          code: hash(EXAM_CODE),
          actions: [],
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    check(
      initial.paper === hash(raw) &&
        (initial.phase === "waiting" || initial.code === hash(EXAM_CODE)),
      "Changed paper or code requires a new exam ID",
    );
    const routes = new Map();
    const app = {
      get: (path, handler) => routes.set("GET " + path, handler),
      post: (path, handler) => routes.set("POST " + path, handler),
    };
    const state = async () => {
      const exam = await exams.findOne(
        { _id: id },
        { projection: { actions: 0 } },
      );
      check(
        exam?.paper === initial.paper &&
          (exam.phase === "waiting" || exam.code === hash(EXAM_CODE)),
        "Exam configuration changed",
        409,
      );
      return exam;
    };
    function publicState(exam, brief = false) {
      return {
        id,
        ...(brief ? {} : { title, instructions, count: questions.length }),
        phase: exam.phase,
        camera: exam.camera,
        end: exam.end,
        started: exam.started,
        now: Date.now(),
      };
    }
    const adminHash = (value) =>
      createHmac("sha256", ADMIN_PASSWORD).update(value).digest("hex");
    const adminFilter = (req) => ({
      _id: id,
      admins: {
        $elemMatch: {
          key: adminHash(req.cookies.admin || ""),
          expires: { $gt: Date.now() },
        },
      },
    });
    const activeAdmin = (exam, key) =>
      exam.admins?.some((a) => a.key === key && a.expires > Date.now());
    const ownsView = (req, exam) =>
      exam.view?.owner === adminHash(req.cookies.admin || "");
    function authorize(req, exam) {
      check(
        req.cookies.admin && activeAdmin(exam, adminHash(req.cookies.admin)),
      );
    }
    const audit = (action, reg) => ({
      actions: { $each: [{ action, reg, time: Date.now() }], $slice: -500 },
    });
    const safe = (a) => ({
      draftId: hash(a.session),
      reg: a.reg,
      name: a.name,
      generation: a.generation,
      status: a.status,
      warnings: a.warnings,
      locked: a.locked,
      revision: a.revision,
      saved: a.saved,
      answers: a.answers,
      flags: a.flags,
    });

    const student = async (sid, brief = false) => {
      check(sid, "Session unavailable. Sign in again.", 401);
      const a = await attempts.findOne(
        { exam: id, session: hash(sid) },
        {
          projection: brief
            ? { answers: 0, original: 0, incidents: 0 }
            : { original: 0 },
        },
      );
      check(a, "Session unavailable. Sign in again.", 401);
      return a;
    };
    await attempts.createIndex({ exam: 1, session: 1 });
    function session(res, key, value) {
      res.setCookie(key, value, {
        httpOnly: true,
        secure: res.secure,
        sameSite: "strict",
        path: "/",
        maxAge: 86400,
      });
    }
    function finish(end, session) {
      return attempts.updateMany(
        { exam: id, status: { $ne: "submitted" } },
        [
          {
            $set: {
              status: "submitted",
              submitted: end,
              original: "$answers",
              auto: true,
            },
          },
        ],
        { session },
      );
    }
    async function endExam(req) {
      const end = Date.now();
      return mongo.withSession((session) =>
        session.withTransaction(
          async () => {
            const closed = await exams.findOneAndUpdate(
              { ...adminFilter(req), phase: "open" },
              {
                $set: { phase: "ended", end, camera: false, view: null },
                $push: { actions: { action: "end", time: end } },
              },
              { returnDocument: "after", session },
            );
            check(closed, "Exam already closed");
            await finish(end, session);
            return closed;
          },
          { writeConcern: { w: "majority" } },
        ),
      );
    }
    app.get("/api/info", async () => publicState(await state()));
    // Store only failed login counters, shared by all function instances.
    const limits = db.collection("login_limits");
    await limits.createIndex({ until: 1 }, { expireAfterSeconds: 0 });
    async function loginCheck(req, kind, valid) {
      const key = hash(id + kind + req.ip + Math.floor(Date.now() / 60000));
      const count = valid
        ? await limits.findOne({ _id: key })
        : await limits.findOneAndUpdate(
            { _id: key },
            {
              $inc: { failures: 1 },
              $setOnInsert: { until: new Date(Date.now() + 120000) },
            },
            { upsert: true, returnDocument: "after" },
          );
      check(
        (count?.failures || 0) < (kind === "admin" ? 15 : 20),
        "Too many sign-in attempts. Try again shortly.",
        429,
      );
      check(valid, "Check your sign-in details");
    }
    app.post("/api/admin-login", async (req, res) => {
      const { password } = req.body;
      await loginCheck(
        req,
        "admin",
        typeof password === "string" && equal(password, ADMIN_PASSWORD),
      );
      const value = token();
      await exams.updateOne(
        { _id: id },
        {
          $unset: { admin: "", expires: "" },
          $push: {
            ...audit("login"),
            admins: {
              $each: [
                { key: adminHash(value), expires: Date.now() + 8 * 3600000 },
              ],
              $slice: -2,
            },
          },
        },
      );
      session(res, "admin", value);
      return { ok: true };
    });
    const rosters = db.collection("rosters");
    if (
      id === "ulul-albab-4-elimination" &&
      !(await rosters.findOne({ _id: id }, { projection: { _id: 1 } }))
    ) {
      const previous = await rosters.findOne({ _id: "practice-01" });
      if (previous)
        await rosters.updateOne(
          { _id: id },
          { $setOnInsert: { candidates: previous.candidates } },
          { upsert: true },
        );
    }
    const validReg = (value) =>
      typeof value === "string" && /^[A-Z0-9_-]{1,48}$/.test(value);
    app.get("/api/roster", async (req) => {
      authorize(req, await state());
      const roster = await rosters.findOne({ _id: id });
      return {
        candidates: Object.entries(roster?.candidates ?? {})
          .map(([reg, name]) => ({ reg, name }))
          .sort((a, b) => a.reg.localeCompare(b.reg, "en", { numeric: true })),
      };
    });
    app.post("/api/roster", async (req) => {
      authorize(req, await state());
      const { action, reg, name, previous, original } = req.body;
      check(
        ["add", "edit", "remove"].includes(action) && validReg(reg),
        "Use letters, numbers, hyphens or underscores for the registration code.",
        400,
      );
      const adding = action === "add",
        removing = action === "remove";
      if (!adding)
        check(
          validReg(previous) &&
            typeof original === "string" &&
            (!removing || reg === previous),
          "Invalid candidate",
          400,
        );
      if (!removing)
        check(
          typeof name === "string" &&
            name.trim().length > 0 &&
            name.length <= 100,
          "Enter the candidate name.",
          400,
        );
      await mongo.withSession((session) =>
        session.withTransaction(async () => {
          const auth = await exams.updateOne(
            { ...adminFilter(req), phase: { $ne: "ended" } },
            { $push: audit("roster-" + action, reg) },
            { session },
          );
          check(
            auth.matchedCount,
            "The exam is closed or your session expired.",
          );
          const doc = await rosters.findOne({ _id: id }, { session });
          const list = doc?.candidates ?? {};
          if (!adding)
            check(
              list[previous] === original,
              "Roster changed. Refresh and try again.",
              409,
            );
          if (adding || reg !== previous)
            check(
              !Object.hasOwn(list, reg),
              "That registration code is already in use.",
              409,
            );
          const used = await attempts.findOne(
            { exam: id, reg: { $in: adding ? [reg] : [previous, reg] } },
            { session, projection: { _id: 1 } },
          );
          if (used)
            check(
              !adding && !removing && reg === previous,
              "Reset this candidate’s attempt before changing or removing the code.",
              409,
            );
          if (!adding) delete list[previous];
          if (!removing) list[reg] = name.trim();
          await rosters.updateOne(
            { _id: id },
            { $set: { candidates: list } },
            { session, upsert: true },
          );
          if (used)
            await attempts.updateOne(
              { _id: used._id },
              { $set: { name: name.trim() } },
              { session },
            );
        }),
      );
      return { ok: true };
    });
    app.post("/api/login", async (req, res) => {
      const { reg, code } = req.body;
      const key = typeof reg === "string" ? reg.trim().toUpperCase() : "";
      const correctCode = typeof code === "string" && equal(code, EXAM_CODE);
      const roster =
        correctCode && validReg(key)
          ? await db
              .collection("rosters")
              .findOne(
                { _id: id },
                { projection: { ["candidates." + key]: 1 } },
              )
          : null;
      const name = roster?.candidates?.[key];
      await loginCheck(
        req,
        "student",
        correctCode && typeof name === "string" && name.length > 0,
      );
      const s = token(),
        filter = { exam: id, reg: key };
      const [exam, a] = await Promise.all([
        state(),
        attempts.findOne(filter, { projection: { session: 1, status: 1 } }),
      ]);
      if (a?.session === hash(req.cookies.sid)) return { ok: true };
      check(exam.phase !== "ended", "Exam has ended");
      if (req.cookies.sid)
        check(
          !(await attempts.findOne(
            { exam: id, session: hash(req.cookies.sid) },
            { projection: { _id: 1 } },
          )),
          "This browser is already registered",
        );
      if (a) {
        const r = await attempts.updateOne(
          {
            ...filter,
            _id: a._id,
            status: { $ne: "submitted" },
            $or: [
              { pending: { $exists: false } },
              { "pending.until": { $lte: Date.now() } },
            ],
          },
          {
            $set: {
              pending: { session: hash(s), name, until: Date.now() + 300000 },
            },
          },
        );
        check(
          r.matchedCount,
          "Already submitted or another request is pending",
        );
      } else {
        try {
          await attempts.insertOne({
            ...filter,
            name: name.trim(),
            session: hash(s),
            generation: 1,
            status: "ready",
            warnings: 0,
            locked: false,
            revision: 0,
            answers: questions.map(() => ""),
            flags: {},
            incidents: [],
            seen: Date.now(),
          });
        } catch (e) {
          if (e.code === 11000)
            check(
              false,
              "Already registered. Try again to request access.",
              409,
            );
          throw e;
        }
        const [current, member] = await Promise.all([
          state(),
          rosters.findOne(
            { _id: id, ["candidates." + key]: name },
            { projection: { _id: 1 } },
          ),
        ]);
        if (current.phase === "ended" || !member) {
          await attempts.deleteOne({
            ...filter,
            status: "ready",
            session: hash(s),
          });
          check(false, "Exam closed or roster changed. Sign in again.");
        }
      }
      session(res, "sid", s);
      return { pending: !!a };
    });
    function viewState(exam, a) {
      const v = exam.view;
      if (
        !exam.camera ||
        !v ||
        v.until < Date.now() ||
        !activeAdmin(exam, v.owner) ||
        (a &&
          (v.reg !== a.reg ||
            v.generation !== a.generation ||
            a.status !== "writing"))
      )
        return null;
      return {
        key: v.key,
        reg: v.reg,
        description: a ? v.answer : v.offer,
        failed: v.failed,
      };
    }
    app.get("/api/me", async (req) => {
      const sid = req.cookies.sid,
        brief = req.query.brief === "1";
      check(sid, "Session unavailable. Sign in again.", 401);
      const [exam, a] = await Promise.all([
        state(),
        attempts.findOne(
          { exam: id, session: hash(sid) },
          {
            projection: brief
              ? { original: 0, answers: 0, incidents: 0 }
              : { original: 0, incidents: 0 },
          },
        ),
      ]);
      if (!a) {
        if (
          await attempts.findOne(
            {
              exam: id,
              "pending.session": hash(sid),
              "pending.until": { $gt: Date.now() },
            },
            { projection: { _id: 1 } },
          )
        )
          return { pending: true, ...publicState(exam) };
        check(false, "Session unavailable. Sign in again.", 401);
      }
      if (exam.phase !== "ended" && (!a.seen || a.seen < Date.now() - 10000))
        await attempts.updateOne(
          { _id: a._id, session: a.session },
          { $max: { seen: Date.now() } },
        );
      return {
        ...publicState(exam, brief),
        view: viewState(exam, a),
        student: safe(a),
        questions:
          !brief && exam.phase === "open" && a.status === "writing" && !a.locked
            ? questions
            : undefined,
      };
    });
    app.get("/api/dashboard", async (req) => {
      const exam = await state();
      authorize(req, exam);
      if (exam.view && exam.view.until <= Date.now())
        await exams.updateOne(
          {
            _id: id,
            "view.key": exam.view.key,
            "view.until": { $lte: Date.now() },
          },
          { $set: { view: null } },
        );
      const rows = await attempts
        .find(
          { exam: id },
          {
            projection: {
              _id: 1,
              name: 1,
              reg: 1,
              status: 1,
              late: 1,
              flags: 1,
              saved: 1,
              locked: 1,
              warnings: 1,
              seen: 1,
              "pending.name": 1,
              "pending.until": 1,
            },
          },
        )
        .toArray();
      if (
        exam.view &&
        ownsView(req, exam) &&
        exam.view.until > Date.now() &&
        exam.view.until < Date.now() + 12000
      )
        await exams.updateOne(
          { ...adminFilter(req), "view.key": exam.view.key },
          { $set: { "view.until": Date.now() + 20000 } },
        );
      return {
        ...publicState(exam),
        view: ownsView(req, exam) ? viewState(exam) : null,
        rows: rows.map(({ pending, _id, ...a }) => ({
          attemptId: _id.toString(),
          ...a,
          online: a.seen > Date.now() - 25000,
          cameraReady: exam.camera,
          request: pending?.until > Date.now() ? pending.name : null,
        })),
      };
    });
    app.get("/api/review", async (req) => {
      authorize(req, await state());
      check(typeof req.query.reg === "string");
      const a = await attempts.findOne({ exam: id, reg: req.query.reg });
      check(a);
      return {
        incidents: a.incidents,
        questions,
        answers: a.status === "submitted" ? a.answers : null,
        original: a.late ? a.original : null,
      };
    });
    app.post("/api/control", async (req) => {
      const exam = await state();
      authorize(req, exam);
      const { action, reg } = req.body;
      check(reg === undefined || (typeof reg === "string" && reg.length <= 48));
      if (action === "reset") {
        const { attemptId, confirmed } = req.body;
        check(
          validReg(reg) &&
            confirmed === true &&
            typeof attemptId === "string" &&
            /^[a-f0-9]{24}$/.test(attemptId),
          "Confirm the current attempt.",
          400,
        );
        await mongo.withSession((session) =>
          session.withTransaction(async () => {
            const active = await exams.findOneAndUpdate(
              { ...adminFilter(req), phase: { $ne: "ended" } },
              { $push: audit("reset", reg) },
              { session, projection: { view: 1 } },
            );
            check(active, "Reset is unavailable after the exam ends.");
            if (active.view?.reg === reg)
              await exams.updateOne(
                { _id: id },
                { $set: { view: null } },
                { session },
              );
            const result = await attempts.deleteOne(
              { _id: new ObjectId(attemptId), exam: id, reg },
              { session },
            );
            check(
              result.deletedCount,
              "Attempt changed. Refresh and try again.",
              409,
            );
          }),
        );
        return { ok: true };
      }
      if (action === "end") return publicState(await endExam(req));
      const predicate = adminFilter(req);
      const fields = {};
      if (action === "logout") {
        await exams.updateOne(predicate, {
          $pull: { admins: { key: adminHash(req.cookies.admin) } },
          $push: audit("logout"),
        });
        return { ok: true };
      }
      if (action === "start") {
        predicate.phase = "waiting";
        Object.assign(fields, {
          phase: "open",
          started: Date.now(),
          code: hash(EXAM_CODE),
        });
      } else if (action === "camera") {
        predicate.phase = { $ne: "ended" };
        predicate.camera = exam.camera;
        Object.assign(fields, { camera: !exam.camera, view: null });
      } else if (action === "watch") {
        fields.view = null;
        if (!reg) predicate["view.owner"] = adminHash(req.cookies.admin);
        if (reg) {
          check(typeof reg === "string");
          predicate.phase = "open";
          predicate.camera = true;
          const a = await attempts.findOne(
            { exam: id, reg, status: "writing" },
            { projection: { generation: 1 } },
          );
          check(a);
          fields.view = {
            owner: adminHash(req.cookies.admin),
            reg,
            generation: a.generation,
            key: token(),
            until: Date.now() + 20000,
          };
        }
      } else {
        check(
          ["unlock", "transfer", "deny"].includes(action) &&
            typeof reg === "string" &&
            exam.phase !== "ended",
        );
        const filter = { exam: id, reg, status: { $ne: "submitted" } };
        let mutation;
        if (action === "unlock") {
          filter.locked = true;
          mutation = {
            $set: { locked: false },
            $push: {
              incidents: { time: Date.now(), reason: "Admin unlocked attempt" },
            },
          };
        } else {
          filter["pending.until"] = { $gt: Date.now() };
          mutation =
            action === "transfer"
              ? [
                  {
                    $set: {
                      session: "$pending.session",
                      generation: { $add: ["$generation", 1] },
                      seen: 0,
                    },
                  },
                  { $unset: "pending" },
                ]
              : { $unset: { pending: "" } };
          if (action === "transfer" && exam.view?.reg === reg)
            fields.view = null;
        }
        await mongo.withSession((session) =>
          session.withTransaction(async () => {
            const r = await exams.updateOne(
              { ...predicate, phase: { $ne: "ended" } },
              { $set: fields, $push: audit(action, reg) },
              { session },
            );
            check(r.matchedCount);
            const u = await attempts.updateOne(filter, mutation, { session });
            check(u.matchedCount, "Request expired or attempt changed");
          }),
        );
        return { ok: true };
      }
      const result = await exams.findOneAndUpdate(
        predicate,
        { $set: fields, $push: audit(action, reg) },
        { returnDocument: "after" },
      );
      check(result, "Exam state changed. Refresh and retry.", 409);
      return publicState(result);
    });
    app.post("/api/signal", async (req) => {
      const { key, role, description, failed } = req.body;
      const exam = await state(),
        v = exam.view;
      check(
        v &&
          exam.camera &&
          v.key === key &&
          v.until > Date.now() &&
          activeAdmin(exam, v.owner),
      );
      const isAdmin = role === "admin";
      if (isAdmin) {
        authorize(req, exam);
        check(ownsView(req, exam));
      } else {
        const a = await student(req.cookies.sid, true);
        check(
          a.reg === v.reg &&
            a.generation === v.generation &&
            a.status === "writing",
        );
      }
      if (description || failed) {
        const field = isAdmin ? "answer" : "offer";
        check(
          failed === true ||
            (description?.type === field &&
              typeof description.sdp === "string" &&
              description.sdp.length < 40000),
        );
        const r = await exams.updateOne(
          {
            _id: id,
            "view.key": key,
            "view.until": { $gt: Date.now() },
            camera: true,
          },
          {
            $set: failed
              ? { "view.failed": true }
              : { ["view." + field]: { type: field, sdp: description.sdp } },
          },
        );
        check(r.matchedCount);
      }
      if (description || failed) return { ok: true };
      if (TURN_KEY_ID && TURN_KEY_API_TOKEN) {
        try {
          return { ice: await cloudflareIce(TURN_KEY_ID, TURN_KEY_API_TOKEN) };
        } catch {
          console.warn(
            "Cloudflare TURN credentials unavailable. Using direct connections.",
          );
        }
      }
      const ice = [];
      if (TURN_URL && TURN_SECRET) {
        const username = Math.floor(Date.now() / 1000 + 3600) + ":" + token();
        ice.push({
          urls: TURN_URL.split(","),
          username,
          credential: createHmac("sha1", TURN_SECRET)
            .update(username)
            .digest("base64"),
        });
      }
      return { ice };
    });
    app.post(
      "/api/save",

      async (req) => {
        const [exam, a] = await Promise.all([
          state(),
          student(req.cookies.sid),
        ]);
        const guard = {
          _id: a._id,
          session: a.session,
          status: a.status,
          revision: a.revision,
          locked: a.locked,
        };
        const { events = [], action, flags } = req.body;
        if (req.body.draftId !== undefined)
          check(
            req.body.draftId === hash(a.session),
            "Session unavailable. Sign in again.",
            401,
          );
        check(Array.isArray(events) && events.length <= 20000);
        const fields = { seen: Date.now() };
        if (flags)
          fields.flags = {
            camera: !!flags.camera,
            fullscreen: !!flags.fullscreen,
          };
        if (action !== undefined)
          check(["", "begin", "submit"].includes(action));
        if (action === "begin") {
          check(exam.phase === "open" && !a.locked && a.status !== "submitted");
          fields.status = "writing";
        }
        let changed = false;
        for (const e of events) {
          check(Number.isSafeInteger(e.n) && Number.isFinite(e.t));
          if (e.n <= a.revision) continue;
          check(
            e.n === a.revision + 1 &&
              a.status !== "ready" &&
              (a.status !== "submitted" || a.auto),
            "Revision conflict",
            409,
          );
          fields.revision = a.revision = e.n;
          if (exam.end && (e.t >= exam.end || a.cutoffSeen)) {
            fields.cutoffSeen = a.cutoffSeen = true;
            continue;
          }
          if (e.kind === "leave") {
            a.warnings++;
            fields.warnings = a.warnings;
            a.incidents.push({
              time: e.t,
              received: Date.now(),
              reason:
                e.reason === "hidden" ? "Page hidden" : "Exited full screen",
            });
            fields.incidents = a.incidents.slice(-500);
            if (a.warnings >= 3) fields.locked = a.locked = true;
          } else {
            check(
              !a.locked &&
                Number.isInteger(e.q) &&
                e.q >= 0 &&
                e.q < questions.length,
              "Attempt locked or invalid answer",
              409,
            );
            let text = e.text;
            if (text === undefined) {
              const old = a.answers[e.q];
              check(
                typeof e.insert === "string" &&
                  Number.isInteger(e.pos) &&
                  Number.isInteger(e.remove) &&
                  e.pos >= 0 &&
                  e.remove >= 0 &&
                  e.pos + e.remove <= old.length,
                "Invalid edit",
              );
              text =
                old.slice(0, e.pos) + e.insert + old.slice(e.pos + e.remove);
            }
            check(
              typeof text === "string" && text.length <= 30000,
              "Invalid answer",
            );
            a.answers[e.q] = text;
            fields["answers." + e.q] = text;
            changed = true;
          }
        }
        if (changed) {
          check(
            Buffer.byteLength(JSON.stringify(a.answers)) <= 1800000,
            "Total answer size is too large. Shorten your answers.",
            413,
          );
          fields.saved = Date.now();
          if (exam.end) fields.late = true;
        }
        if (action === "submit" && !exam.end && a.status !== "submitted") {
          check(!a.locked && a.status === "writing");
          fields.status = "submitted";
          fields.submitted = Date.now();
        }
        if (Object.keys(fields).length) {
          const result = await attempts.updateOne(guard, { $set: fields });
          check(result.matchedCount, "Attempt changed. Retry sync.", 409);
        }
        const snapshot = safe({ ...a, ...fields });
        if (req.body.compact) delete snapshot.answers;
        return {
          ...publicState(exam, req.body.compact),
          view: viewState(exam, { ...a, ...fields }),
          student: snapshot,
        };
      },
    );
    return { routes, close: () => mongo.close() };
  } catch (error) {
    await mongo.close();
    throw error;
  }
}
