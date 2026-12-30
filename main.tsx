import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

import { get, set, del } from "idb-keyval";
import {
  BookOpen,
  ArrowRight,
  UserRound,
  Hash,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
  Video,
  VideoOff,
  WifiOff,
  CheckCircle2,
  LogOut,
  TriangleAlert,
  Play,
  Square,
  Clock3,
  FileText,
  Monitor,
  Unlock,
  ChevronLeft,
} from "lucide-react";
import "./style.css";
const admin = location.pathname === "/admin";
async function api(path: string, body?: any) {
  const r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(15000),
        }
      : { signal: AbortSignal.timeout(15000) },
  );
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Request failed");
  return d;
}
const time = (v: number) => (v ? new Date(v).toLocaleTimeString() : "—");
function Brand() {
  return (
    <div className="brand">
      <span>
        <BookOpen size={26} />
      </span>
      Albab
    </div>
  );
}
function Art() {
  return (
    <svg
      className="art"
      viewBox="0 0 500 480"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#43817b" />
          <stop offset="1" stopColor="#efc98b" />
        </linearGradient>
        <path id="arch" d="M85 480V238Q85 132 250 50Q415 132 415 238V480Z" />
        <clipPath id="window">
          <use href="#arch" />
        </clipPath>
        <pattern
          id="grain"
          width="36"
          height="36"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 18L18 0 36 18 18 36Z M5 5H31V31H5Z"
            fill="none"
            stroke="#e7c785"
            strokeWidth=".65"
          />
        </pattern>
      </defs>
      <rect width="500" height="480" fill="url(#grain)" opacity=".12" />
      <g stroke="#deb977" strokeWidth="1" fill="none">
        <use href="#arch" transform="translate(-13 -16) scale(1.052)" />
        <use
          href="#arch"
          transform="translate(-25 -30) scale(1.1)"
          opacity=".42"
        />
      </g>
      <g clipPath="url(#window)">
        <rect width="500" height="480" fill="url(#sky)" />
        <circle cx="250" cy="223" r="65" fill="#ffdf99" />
        {[76, 90, 104, 118, 132].map((r) => (
          <circle
            key={r}
            cx="250"
            cy="223"
            r={r}
            stroke="#ffe6a6"
            opacity=".38"
            fill="none"
          />
        ))}
        <path
          fill="#769589"
          d="M0 210L60 202 142 254 172 232 250 281 331 220 354 235 437 170 500 220V480H0"
        />
        <path fill="#427774" d="M0 220Q100 225 196 285T500 250V480H0" />
        {[90, 116, 378, 406, 344].map((x, i) => (
          <path
            key={x}
            fill="#245e5c"
            transform={"translate(" + x + " " + (267 + (i % 3) * 16) + ")"}
            d="M0 -57Q-18 -15 -8 15H8Q18 -15 0 -57"
          />
        ))}
        <path fill="#275f5b" d="M0 314Q100 355 254 298T500 263V480H0" />
        <path
          fill="#dfbd7c"
          d="M234 305Q360 306 250 333T304 430H166Q110 355 235 330T234 305"
        />
        <g stroke="#24524d" fill="none" strokeWidth="2">
          {[0, 1, 2].map((i) => (
            <path
              key={i}
              transform={
                "translate(" + (176 + i * 24) + " " + (162 - (i % 2) * 15) + ")"
              }
              d="M0 0Q7 0 10 6Q13 0 20 0"
            />
          ))}
        </g>
      </g>
      <path fill="#104540" d="M0 286Q100 285 240 373T500 349V480H0" />
      <path fill="#0b3735" d="M0 414Q144 432 304 355T500 304V480H0" />
      {Array.from({ length: 14 }, (_, i) => (
        <path
          key={i}
          d={
            "M0 " +
            (326 + i * 8) +
            " Q120 " +
            (310 + i * 11) +
            " 240 " +
            (398 + i * 7) +
            " T500 " +
            (370 + i * 8)
          }
          stroke="#93ba90"
          opacity=".19"
          fill="none"
        />
      ))}
    </svg>
  );
}
function Login({ info }: { info: any }) {
  const [show, see] = useState(false),
    [error, fail] = useState(""),
    [busy, send] = useState(false);
  return (
    <main className="login">
      <section className="poster">
        <Brand />
        <div className="intro">
          <small>EXAMINATION PORTAL</small>
          <h1>
            Online
            <br />
            examination
          </h1>
          <p>{info.title}</p>
        </div>
        <Art />
      </section>
      <section className="formside">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            send(true);
            try {
              await api(
                admin ? "admin-login" : "login",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              location.reload();
            } catch (e: any) {
              fail(e.message);
              send(false);
            }
          }}
        >
          <div className="round">{admin ? <ShieldCheck /> : <BookOpen />}</div>
          <h2>{admin ? "Admin sign in" : "Student sign in"}</h2>
          <p>
            {admin
              ? "Enter the superadmin password."
              : "Enter your details to join the exam."}
          </p>
          {!admin && (
            <>
              <label>
                Full name
                <div className="field">
                  <UserRound />
                  <input
                    required
                    name="name"
                    autoComplete="name"
                    maxLength={100}
                    placeholder="Enter your full name"
                  />
                </div>
              </label>
              <label>
                Registration number
                <div className="field">
                  <Hash />
                  <input
                    required
                    name="reg"
                    maxLength={48}
                    placeholder="Enter your registration number"
                  />
                </div>
              </label>
            </>
          )}
          <label>
            {admin ? "Password" : "Exam code"}
            <div className="field">
              <KeyRound />
              <input
                required
                autoComplete={admin ? "current-password" : "off"}
                type={show ? "text" : "password"}
                name={admin ? "password" : "code"}
                placeholder={
                  admin ? "Enter password" : "Enter the shared exam code"
                }
              />
              <button
                type="button"
                className="plain"
                aria-label="Show or hide"
                onClick={() => see(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="wide" disabled={busy}>
            {busy ? "Signing in…" : admin ? "Sign in" : "Continue"}
            <ArrowRight />
          </button>
          {admin && (
            <div className="foot">
              <a href="/">Student sign in</a>
            </div>
          )}
        </form>
      </section>
    </main>
  );
}

// WebRTC carries video. Short-lived MongoDB offers allow either peer
// to reconnect through any Vercel function instance.
function useCamera(view: any, flag: () => void) {
  const [live, setLive] = useState(false),
    video = useRef<HTMLVideoElement>(null);
  const connection = useRef<RTCPeerConnection | null>(null);
  const key = view?.key,
    description = view?.description?.sdp,
    failed = view?.failed;
  const last = useRef(Date.now());
  useEffect(() => {
    last.current = Date.now();
  }, [view]);
  useEffect(() => {
    setLive(false);
    if (!key || failed || (admin && !description)) return;
    let closed = false,
      media: MediaStream | undefined,
      p: RTCPeerConnection | undefined;
    const signal = (body: any) =>
      api("signal", { key, role: admin ? "admin" : "student", ...body });
    function close() {
      closed = true;
      media?.getTracks().forEach((t) => t.stop());
      p?.close();
      connection.current = null;
      setLive(false);
      if (video.current) video.current.srcObject = null;
    }
    function failure() {
      if (closed) return;
      close();
      flag();
      signal({ failed: true }).catch(() => {});
    }
    const timer = setInterval(() => {
      if (Date.now() - last.current > 17000) close();
    }, 1000);
    async function begin() {
      const { ice } = await signal({});
      if (closed) return;
      p = new RTCPeerConnection({ iceServers: ice });
      connection.current = p;
      p.onconnectionstatechange = () => {
        if (p?.connectionState === "failed") failure();
      };
      if (admin) {
        p.ontrack = (e) => {
          if (video.current) video.current.srcObject = e.streams[0];
          setLive(true);
        };
        await p.setRemoteDescription({ type: "offer", sdp: description });
        await p.setLocalDescription(await p.createAnswer());
      } else {
        media = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 480 }, frameRate: { ideal: 12 } },
          audio: false,
        });
        if (closed) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        setLive(true);
        for (const track of media.getTracks()) {
          p.addTrack(track, media);
          track.onended = failure;
        }
        await p.setLocalDescription(await p.createOffer());
      }
      if (p.iceGatheringState !== "complete")
        await new Promise<void>((resolve) => {
          const wait = setTimeout(resolve, 3500);
          p!.onicegatheringstatechange = () => {
            if (p?.iceGatheringState === "complete") {
              clearTimeout(wait);
              resolve();
            }
          };
        });
      if (!closed) await signal({ description: p.localDescription });
    }
    begin().catch(failure);
    return () => {
      clearInterval(timer);
      close();
    };
  }, [key, failed, admin ? description : null]);
  useEffect(() => {
    const p = connection.current;
    if (!admin && description && p && p.signalingState === "have-local-offer")
      p.setRemoteDescription({ type: "answer", sdp: description }).catch(() => {
        p.close();
        setLive(false);
      });
  }, [key, description]);
  return { live, video };
}
function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header>
      <Brand />
      <div className="actions">{children}</div>
    </header>
  );
}
function Student({ init }: { init: any }) {
  const [mustResume, resume] = useState(init.student.status === "writing"),
    [data, update] = useState(init),
    [answers, write] = useState<string[]>(init.student.answers),
    [q, pick] = useState(0),
    [status, note] = useState("Saved"),
    [paused, pause] = useState(false),
    [warnings, warn] = useState(init.student.warnings),
    [error, fail] = useState(""),
    [ready, prepare] = useState(false),
    [busy, working] = useState(false);
  const a = data.student,
    key = [data.id, a.reg, a.generation, a.draftId].join(":"),
    ref = useRef<any>(null);
  const s = (ref.current ??= {
    events: [],
    seq: a.revision,
    paused: false,
    warnings: a.warnings,
    flags: { ...a.flags },
    clock: init.now - performance.now(),
    queue: Promise.resolve(),
    storage: true,
    dirty: false,
  } as any);
  s.data = data;
  const writing = data.phase === "open" && a.status === "writing";
  const locked = a.locked || s.localLock;
  const { live } = useCamera(writing && data.camera ? data.view : null, () => {
    s.flags.camera = true;
    s.dirty = true;
    sync();
  });
  function store() {
    const draft = { events: s.events.slice(), paused: s.paused };
    s.queue = s.queue
      .then(() =>
        draft.events.length || draft.paused ? set(key, draft) : del(key),
      )
      .then(() => {
        s.storage = true;
      })
      .catch(() => {
        s.storage = false;
        fail("Local save failed. Keep this page open until synced.");
      });
  }
  function add(e: any) {
    s.events.push({
      ...e,
      n: ++s.seq,
      t: Math.round(performance.now() + s.clock),
    });
    store();
    note(navigator.onLine ? "Saving…" : "Offline · Waiting to sync");
  }
  async function sync(action = "", pull = false) {
    if (!s.ready) return;
    if (s.sending) {
      s.again = true;
      return;
    }
    s.sending = true;
    working(true);
    try {
      let d: any;
      if (s.events.length || action || s.dirty) {
        const batch = [];
        let size = 0;
        for (const e of s.events) {
          size += JSON.stringify(e).length * 3;
          if (size > 1800000 || batch.length >= 10000) break;
          batch.push(e);
        }
        const more = batch.length < s.events.length;
        d = await api("save", {
          compact: true,
          events: batch,
          action: more ? "" : action,
          flags: s.flags,
        });
        s.dirty = false;
        s.events = s.events.filter((e: any) => e.n > d.student.revision);
        s.seq = Math.max(s.seq, d.student.revision);
        if (d.student.locked) s.localLock = false;
        if (!s.events.length) {
          s.warnings = d.student.warnings;
          warn(s.warnings);
        }
        store();
        if (more) {
          s.again = true;
          if (action === "submit") fail("Finish syncing before submitting.");
        }
        if (
          action === "begin" ||
          d.phase !== s.data.phase ||
          d.student.locked !== s.data.student.locked
        )
          d = await api("me");
        else d.questions = s.data.questions;
      } else if (pull) {
        d = await api("me?brief=1");
        if (
          d.student?.status === "writing" &&
          !d.student.locked &&
          !s.data.questions
        )
          d = await api("me");
        else d.questions = s.data.questions;
      }
      if (d) {
        d = { ...s.data, ...d };
        if (!d.student || d.student.generation !== a.generation) {
          location.reload();
          return;
        }
        s.clock = d.now - performance.now();
        if (!d.student.locked && !s.events.length) s.localLock = false;
        if (d.phase === "ended" || d.student.status === "submitted") {
          s.data = d;
          if (s.events.length) s.again = true;
          if (document.fullscreenElement)
            document.exitFullscreen().catch(() => {});
          s.paused = false;
          pause(false);
        }
        update(d);
        s.data = d;
        if (!s.events.length) {
          note("Saved");
          if (s.storage) fail("");
        }
      }
    } catch (e: any) {
      if (e.message.includes("Session unavailable")) {
        location.reload();
        return;
      }
      note("Waiting to sync");
      if (!/fetch|timeout|network|load failed/i.test(e.message))
        fail(e.message);
    } finally {
      s.sending = false;
      working(false);
      if (s.again) {
        s.again = false;
        void sync("", true);
      }
    }
  }
  useEffect(() => {
    async function boot() {
      try {
        const draft = await get(key);
        if (draft) {
          s.events = draft.events.filter((e: any) => e.n > a.revision);
          const next = [...answers];
          for (const e of s.events) {
            s.seq = e.n;
            if (e.kind === "leave") s.warnings++;
            else
              next[e.q] =
                e.text ??
                next[e.q].slice(0, e.pos) +
                  e.insert +
                  next[e.q].slice(e.pos + e.remove);
          }
          s.localLock = s.warnings >= 3 && s.warnings > a.warnings;
          write(next);
          warn(s.warnings);
          s.paused = draft.paused;
          pause(s.paused);
        }
      } catch {
        fail("Local backup unavailable. Keep this window open.");
      }
      s.ready = true;
      prepare(true);

      sync("", true);
    }
    boot();
    function refresh() {
      sync("", true);
    }
    function lost() {
      note("Offline · Waiting to sync");
    }
    function leave(reason: string) {
      const d = s.data;
      if (
        !s.ready ||
        d.phase !== "open" ||
        d.student.status !== "writing" ||
        s.paused ||
        s.localLock ||
        d.student.locked ||
        s.finalizing ||
        s.resuming
      )
        return;
      s.paused = true;
      pause(true);
      warn(++s.warnings);
      s.localLock = s.warnings >= 3;
      add({ kind: "leave", reason });
      sync();
    }
    function visible() {
      if (document.hidden) leave("hidden");
      else refresh();
    }
    function full() {
      if (!document.fullscreenElement && s.entered) leave("fullscreen");
    }
    function before(e: BeforeUnloadEvent) {
      if (s.events.length) {
        e.preventDefault();
        e.returnValue = true;
      }
    }

    window.addEventListener("online", refresh);
    window.addEventListener("offline", lost);
    window.addEventListener("beforeunload", before);
    document.addEventListener("visibilitychange", visible);
    document.addEventListener("fullscreenchange", full);
    const tick = setInterval(() => {
      if (
        !s.sending &&
        navigator.onLine &&
        (s.events.length || s.dirty || s.data.student.status !== "submitted")
      )
        sync("", true);
    }, 5000);
    return () => {
      clearInterval(tick);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", lost);
      window.removeEventListener("beforeunload", before);
      document.removeEventListener("visibilitychange", visible);
      document.removeEventListener("fullscreenchange", full);
    };
  }, []);
  async function begin() {
    s.resuming = true;
    try {
      if (!document.fullscreenElement)
        await document.documentElement.requestFullscreen();
      s.entered = true;
      s.flags.fullscreen = false;
    } catch {
      s.flags.fullscreen = true;
    }
    s.resuming = false;
    resume(false);
    s.dirty = true;
    s.paused = false;
    pause(false);
    store();
    await sync(writing ? "" : "begin", true);
  }
  const done = data.phase === "ended" || a.status === "submitted";
  return (
    <>
      <Header>
        {live ? (
          <b className="danger">● Camera live</b>
        ) : (
          writing && data.camera && <span>Camera monitoring enabled</span>
        )}
        <span>
          {a.name} · {a.reg}
        </span>
      </Header>
      <main className="student">
        {error && <p role="alert">{error}</p>}
        {!ready ? (
          <p>Restoring answers…</p>
        ) : done ? (
          <section className="card">
            <CheckCircle2 />
            <h2>
              {s.events.length
                ? "Exam closed · Sync pending"
                : "Exam submitted"}
            </h2>
            <p>
              {s.events.length
                ? "Keep this page open until pending changes sync."
                : "Your submission is on file."}
            </p>
            <b>{status}</b>
          </section>
        ) : locked || paused || mustResume ? (
          <section className="card">
            <TriangleAlert />
            <h2>{locked ? "Exam locked" : "Exam paused"}</h2>
            {paused || locked ? (
              <p>Warning {warnings} · You left the exam screen.</p>
            ) : (
              <p>Return to your saved attempt.</p>
            )}
            {locked ? (
              <p>Wait for the administrator to unlock your attempt.</p>
            ) : (
              <button disabled={busy} onClick={begin}>
                Resume exam
              </button>
            )}
          </section>
        ) : !writing || !data.questions ? (
          <section className="card">
            <small>{data.count} LONG-ANSWER QUESTIONS</small>
            <h2>{data.title}</h2>
            <h3>Before you begin</h3>
            <ol>
              {data.instructions.map((x: string) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
            <p>Camera monitoring is {data.camera ? "enabled" : "off"}.</p>
            {data.phase === "waiting" ? (
              <div className="notice">
                <Clock3 /> Waiting for the administrator to start
              </div>
            ) : (
              <button disabled={busy} onClick={begin}>
                Start exam <ArrowRight />
              </button>
            )}
          </section>
        ) : (
          <>
            <div className="bar">
              <b>{data.title}</b>
              <span>
                {status} · {warnings} warnings
              </span>
            </div>
            <section className="card">
              <nav>
                {answers.map((_, i) => (
                  <button
                    key={i}
                    className={q === i ? "" : "light"}
                    onClick={() => pick(i)}
                  >
                    {i + 1}
                  </button>
                ))}
              </nav>
              <h3>Question {q + 1}</h3>
              <p className="prompt">{data.questions[q]}</p>
              <textarea
                aria-label="Answer"
                placeholder="Write your answer here…"
                value={answers[q]}
                maxLength={30000}
                disabled={!!s.finalizing}
                onChange={(e) => {
                  const text = e.target.value;
                  write(answers.map((x, i) => (i === q ? text : x)));
                  const old = answers[q];
                  let pos = 0,
                    end = 0;
                  while (
                    pos < Math.min(text.length, old.length) &&
                    old[pos] === text[pos]
                  )
                    pos++;
                  while (
                    end < Math.min(text.length, old.length) - pos &&
                    old[old.length - 1 - end] === text[text.length - 1 - end]
                  )
                    end++;
                  add({
                    q,
                    pos,
                    remove: old.length - end - pos,
                    insert: text.slice(pos, text.length - end),
                  });
                }}
              />
              <div className="bar">
                <span>
                  {answers[q].trim().split(/\s+/).filter(Boolean).length} words
                </span>
                {q < answers.length - 1 ? (
                  <button onClick={() => pick(q + 1)}>
                    Next question <ArrowRight />
                  </button>
                ) : (
                  <button
                    disabled={busy}
                    onClick={async () => {
                      if (
                        confirm(
                          "Submit all answers? You cannot edit after submitting.",
                        )
                      ) {
                        s.finalizing = true;
                        await sync("submit");
                        s.finalizing = false;
                        working(false);
                      }
                    }}
                  >
                    Submit exam
                  </button>
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
function Dashboard({ init }: { init: any }) {
  const [d, setD] = useState(init),
    [detail, show] = useState<any>(),
    [error, fail] = useState(""),
    [watching, watch] = useState("");
  const { video, live } = useCamera(
    d.camera && watching === d.view?.reg ? d.view : null,
    () => {},
  );
  async function reload() {
    try {
      const fresh = await api("dashboard");
      setD(fresh);
      if (!fresh.camera) watch("");
      fail("");
    } catch (e: any) {
      if (e.message === "Access denied") location.reload();
      else fail("Dashboard disconnected. Retrying…");
    }
  }
  useEffect(() => {
    const t = setInterval(reload, 2000);
    return () => clearInterval(t);
  }, []);
  async function control(action: string, reg?: string) {
    if (
      action === "end" &&
      !confirm("End the exam and automatically submit all attempts?")
    )
      return;
    if (
      action === "transfer" &&
      !confirm(
        "Verified this student independently? Unsynced work on their previous device cannot transfer.",
      )
    )
      return;
    try {
      await api("control", { action, reg });
      if (action === "logout") location.reload();
      else reload();
    } catch (e: any) {
      fail(e.message);
    }
  }
  const rows: any[] = d.rows;
  return (
    <>
      <Header>
        <span>Administrator</span>
        <button className="light" onClick={() => control("logout")}>
          <LogOut />
          Sign out
        </button>
      </Header>
      <main className="dash">
        <div className="bar">
          <div>
            <small>{d.phase.toUpperCase()}</small>
            <h2>{d.title}</h2>
          </div>
          <div className="actions">
            <button
              disabled={d.phase === "ended"}
              className="light"
              onClick={() => control("camera")}
            >
              {d.camera ? <Video /> : <VideoOff />} Camera{" "}
              {d.camera ? "on" : "off"}
            </button>
            {d.phase === "waiting" ? (
              <button onClick={() => control("start")}>
                <Play /> Start exam
              </button>
            ) : d.phase === "open" ? (
              <button className="red" onClick={() => control("end")}>
                <Square /> End exam
              </button>
            ) : (
              <b>Closed at {time(d.end)}</b>
            )}
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="stats">
          {["Registered", "Online", "Locked", "Submitted"].map((l, i) => (
            <div key={l}>
              {l}
              <strong>
                {
                  [
                    rows.length,
                    rows.filter((a) => a.online).length,
                    rows.filter((a) => a.locked && a.status !== "submitted")
                      .length,
                    rows.filter((a) => a.status === "submitted").length,
                  ][i]
                }
              </strong>
            </div>
          ))}
        </div>
        {watching && d.camera && (
          <section className="card">
            <div className="bar">
              <b>
                {watching} ·{" "}
                {live
                  ? "Live"
                  : d.view?.failed
                    ? "Camera unavailable"
                    : "Waiting for video or permission"}
              </b>
              <button
                onClick={() => {
                  control("watch");
                  watch("");
                }}
              >
                Stop viewing
              </button>
            </div>
            <video ref={video} muted autoPlay playsInline />
          </section>
        )}
        <section className="table">
          <h3>Students</h3>
          {!rows.length ? (
            <p>Students will appear here when they sign in.</p>
          ) : (
            rows.map((a) => (
              <div className="row" key={a.reg}>
                <div>
                  <b>{a.name}</b>
                  <p>{a.reg}</p>
                </div>
                <div>
                  {a.online ? "● Online" : "Offline"} · {a.status}
                  <p>Saved {time(a.saved)}</p>
                </div>
                <div>
                  {a.warnings} warnings{a.locked && " · Locked"}
                  {a.late && " · Late sync"}
                  {a.flags.camera && " · Camera unavailable"}
                  {a.flags.fullscreen && " · No fullscreen"}
                </div>
                <div className="actions">
                  {a.request && (
                    <>
                      Request from {a.request}
                      <button onClick={() => control("transfer", a.reg)}>
                        Approve device
                      </button>
                      <button
                        className="light"
                        onClick={() => control("deny", a.reg)}
                      >
                        Deny
                      </button>
                    </>
                  )}
                  {a.locked && a.status !== "submitted" && (
                    <button onClick={() => control("unlock", a.reg)}>
                      <Unlock />
                      Unlock
                    </button>
                  )}
                  {a.online &&
                    a.cameraReady &&
                    d.camera &&
                    a.status === "writing" && (
                      <button
                        className="light"
                        onClick={() => {
                          watch(a.reg);
                          control("watch", a.reg);
                          window.scrollTo(0, 0);
                        }}
                      >
                        <Video />
                        View
                      </button>
                    )}
                  <button
                    className="light"
                    onClick={async () => {
                      try {
                        show({
                          ...(await api(
                            "review?reg=" + encodeURIComponent(a.reg),
                          )),
                          name: a.name,
                        });
                      } catch (e: any) {
                        fail(e.message);
                      }
                    }}
                  >
                    Review
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
        {detail && (
          <div className="overlay">
            <section className="card">
              <button className="light" onClick={() => show(null)}>
                <ChevronLeft />
                Back
              </button>
              <h2>{detail.name}</h2>
              <h3>Incident history</h3>
              {!detail.incidents.length && <p>No departures recorded.</p>}
              {detail.incidents.map((x: any, i: number) => (
                <p key={i}>
                  {time(x.time)} · {x.reason}
                </p>
              ))}
              {detail.answers?.map((x: string, i: number) => (
                <article key={i}>
                  <h3>{detail.questions[i]}</h3>
                  <p className="answer">{x || "No answer"}</p>
                  {detail.original && (
                    <details>
                      <summary>Original at closure</summary>
                      <p className="answer">{detail.original[i]}</p>
                    </details>
                  )}
                </article>
              ))}
            </section>
          </div>
        )}
      </main>
    </>
  );
}
async function boot() {
  const root = createRoot(document.getElementById("root")!);
  try {
    const info = await api("info");
    try {
      const d = await api(admin ? "dashboard" : "me");
      if (d.pending) {
        root.render(
          <main className="student">
            <section className="card">
              <h2>Device approval needed</h2>
              <p>
                Waiting for the administrator to approve this browser. This
                request expires in five minutes.
              </p>
            </section>
          </main>,
        );
        setTimeout(() => location.reload(), 4000);
      } else if (admin) root.render(<Dashboard init={d} />);
      else if (navigator.locks)
        void navigator.locks.request(
          "albab-writing",
          { ifAvailable: true },
          async (lock) => {
            if (!lock) {
              root.render(
                <main className="student">
                  <h2>Exam already open</h2>
                  <p>Close the other exam tab and refresh this page.</p>
                </main>,
              );
              return;
            }
            root.render(<Student init={d} />);
            await new Promise(() => {});
          },
        );
      else root.render(<Student init={d} />);
    } catch {
      root.render(<Login info={info} />);
    }
  } catch {
    root.render(
      <main className="student">
        <h2>Waiting for connection</h2>
        <p>Saved drafts will be restored when you reconnect.</p>
      </main>,
    );
    setTimeout(() => location.reload(), 5000);
  }
}
boot();
