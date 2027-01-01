"use client";
import React, { useEffect, useRef, useState } from "react";

import { get, set, del } from "idb-keyval";
import {
  Download,
  ArrowRight,
  Hash,
  KeyRound,
  Eye,
  EyeOff,
  Video,
  VideoOff,
  CheckCircle2,
  LogOut,
  TriangleAlert,
  Play,
  Square,
  Clock3,
  Unlock,
  ChevronLeft,
  X,
} from "lucide-react";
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
  const d = await r.json().catch(() => ({
    error: "The exam service did not return a valid response.",
  }));
  if (!r.ok)
    throw Object.assign(Error(d.error || "Request failed"), {
      status: r.status,
    });
  return d;
}
const clockFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});
const time = (v: number) => (v ? clockFormat.format(v) : "—");
function Brand() {
  return (
    <div className="brand">
      <span className="cube" aria-hidden="true" />
      ULUL ALBAB 4.0
    </div>
  );
}
function Organizer() {
  return (
    <footer className="organizer">
      <span>Organized by</span>
      <strong>DEPARTMENT OF STUDY OF RELIGION</strong>
      <strong>DARUL HUDA ISLAMIC UNIVERSITY,</strong>
      <div>chemmad, Kerala</div>
      <div className="credit">
        Made by{" "}
        <a
          href="https://outdotdigital.com"
          target="_blank"
          rel="noopener noreferrer"
        >
          Outdot · Outdotdigital.com
        </a>
      </div>
    </footer>
  );
}
function Login({ admin }: { admin: boolean }) {
  const [show, see] = useState(false),
    [error, fail] = useState(""),
    [busy, send] = useState(false);
  return (
    <main className="login">
      <section
        className="poster"
        aria-label="Ulul Albab 4.0 · All Kerala Proud Muslim Contest"
      >
        <div
          className="artwork"
          role="img"
          aria-label="Elimination Round, 30 December 2026. First round online exam, second round reel making."
        />
      </section>
      <section className="formside">
        <form
          method="post"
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
          <div className="kicker">
            <span aria-hidden="true" /> {admin ? "ADMIN PORTAL" : "ROUND 01"}{" "}
            <i /> ONLINE EXAM
          </div>
          <h2>{admin ? "Admin sign in" : "Candidate sign in"}</h2>
          <p>
            {admin
              ? "Enter the superadmin password."
              : "Enter your registration code and exam code."}
          </p>
          {!admin && (
            <>
              <label>
                Registration code
                <div className="field">
                  <Hash />
                  <input
                    required
                    name="reg"
                    autoCapitalize="characters"
                    spellCheck={false}
                    autoComplete="off"
                    maxLength={48}
                    placeholder="Enter your registration code"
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
              <a href="/">Candidate sign in</a>
            </div>
          )}
          <Organizer />
        </form>
      </section>
    </main>
  );
}

// WebRTC carries video. Short-lived MongoDB offers allow either peer
// to reconnect through any Vercel function instance.
function cameraReason(code: any) {
  const labels: Record<string, string> = {
    permission: "Camera permission blocked",
    missing: "No camera found",
    busy: "Camera busy or inaccessible",
    unsupported: "Camera unsupported in this browser",
    network: "Video connection failed",
    relay: "Direct connection failed · TURN unavailable",
    stopped: "Camera stopped",
    signal: "Video setup failed",
  };
  return labels[code] || "Camera unavailable";
}
// The candidate owns the camera track. A supervisor only owns a peer connection.
function useCapture(
  required: boolean,
  writing: boolean,
  changed: (reason: string) => void,
) {
  const [stream, setStream] = useState<MediaStream>(),
    [problem, setProblem] = useState(""),
    [pending, setPending] = useState(false);
  const owner = useRef<{
    media?: MediaStream;
    pending?: boolean;
    attempted?: boolean;
  }>({});
  const callback = useRef(changed);
  callback.current = changed;
  async function open() {
    const current = owner.current;
    if (!required || current.pending) return;
    current.pending = true;
    current.attempted = true;
    setPending(true);
    setProblem("");
    const stop = () => current.media?.getTracks().forEach((t) => t.stop());
    stop();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
      const media = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 480 }, frameRate: { ideal: 10 } },
        audio: false,
      });
      current.media = media;
      if (owner.current !== current) {
        stop();
        return;
      }
      const track = media.getVideoTracks()[0];
      const check = () => {
        if (owner.current !== current || current.media !== media) return;
        const ok =
          track?.readyState === "live" && track.enabled && !track.muted;
        const reason = ok ? "" : "stopped";
        setStream(ok ? media : undefined);
        setProblem(reason);
        callback.current(reason);
      };
      track.onended = check;
      track.onmute = check;
      track.onunmute = check;
      media.addEventListener("inactive", check);
      check();
    } catch (e: any) {
      if (owner.current !== current) return;
      stop();
      const reason =
        e.message === "unsupported"
          ? "unsupported"
          : ["NotAllowedError", "SecurityError"].includes(e.name)
            ? "permission"
            : e.name === "NotFoundError"
              ? "missing"
              : "busy";
      setStream(undefined);
      setProblem(reason);
      callback.current(reason);
    } finally {
      if (owner.current === current) {
        current.pending = false;
        setPending(false);
      }
    }
  }
  useEffect(() => {
    if (!required) {
      setStream(undefined);
      setProblem("");
      setPending(false);
    }
    return () => {
      const previous = owner.current;
      owner.current = {};
      previous.media?.getTracks().forEach((t) => t.stop());
    };
  }, [required]);
  useEffect(() => {
    if (required && writing && !owner.current.attempted) void open();
  }, [required, writing]);
  return { stream: required ? stream : undefined, problem, pending, open };
}
function useCamera(
  view: any,
  flag: (reason: string) => void,
  admin = false,
  media?: MediaStream,
) {
  const [issue, report] = useState("");
  const [direct, setDirect] = useState(false);
  const [live, setLive] = useState(false),
    video = useRef<HTMLVideoElement>(null);
  const connection = useRef<RTCPeerConnection | null>(null);
  const key = view?.key,
    description = view?.description?.sdp,
    failed = !!view?.failed;
  const last = useRef(Date.now());
  useEffect(() => {
    last.current = Date.now();
  }, [view]);
  useEffect(() => {
    setLive(false);
    report("");
    setDirect(false);
    if (!key || failed || (!admin && !media) || (admin && !description)) return;
    let noRelay = false,
      closed = false,
      p: RTCPeerConnection | undefined;
    const signal = (body: any) =>
      api("signal", {
        key,
        reg: view.reg,
        version: view.version,
        role: admin ? "admin" : "student",
        ...body,
      });
    function close() {
      closed = true;

      p?.close();
      connection.current = null;
      setLive(false);
      if (video.current) video.current.srcObject = null;
    }
    function failure(reason: string) {
      if (closed) return;
      close();
      report(reason);
      flag(reason);
      signal({ failed: true, reason }).catch(() => {});
    }
    const timer = setInterval(() => {
      if (Date.now() - last.current > 17000) close();
    }, 1000);
    async function begin() {
      const { ice } = await signal({});
      if (closed) return;
      noRelay = !ice.some((entry: RTCIceServer) =>
        [entry.urls].flat().some((url) => /^turns?:/.test(url)),
      );
      setDirect(noRelay);
      p = new RTCPeerConnection({ iceServers: ice });
      connection.current = p;
      p.onconnectionstatechange = () => {
        if (p?.connectionState === "failed")
          failure(noRelay ? "relay" : "network");
        if (!admin && !closed && p?.connectionState === "connected") flag("");
        if (admin && !closed) setLive(p?.connectionState === "connected");
      };
      if (admin) {
        p.ontrack = (e) => {
          if (video.current) {
            video.current.srcObject = e.streams[0];
            video.current.play().catch(() => {});
          }
        };
        await p.setRemoteDescription({ type: "offer", sdp: description });
        await p.setLocalDescription(await p.createAnswer());
      } else {
        if (!media) return;
        setLive(true);
        for (const track of media.getTracks()) {
          const sender = p.addTrack(track, media);
          if (view.grid) {
            const params = sender.getParameters();
            if (params.encodings?.length) {
              params.encodings[0].maxBitrate = 100000;
              params.encodings[0].maxFramerate = 8;
              await sender.setParameters(params).catch(() => {});
            }
          }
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
    begin().catch((e: any) => {
      const causes: Record<string, string> = {
        NotAllowedError: "permission",
        SecurityError: "permission",
        NotFoundError: "missing",
        NotReadableError: "busy",
        AbortError: "busy",
      };
      failure(causes[e.name] || "signal");
    });
    return () => {
      clearInterval(timer);
      close();
    };
  }, [key, failed, media, admin ? description : null]);
  useEffect(() => {
    const p = connection.current;
    if (!admin && description && p && p.signalingState === "have-local-offer")
      p.setRemoteDescription({ type: "answer", sdp: description }).catch(() => {
        p.close();
        setLive(false);
      });
  }, [key, description]);
  return { live, video, direct, issue };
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
  const [covered, cover] = useState(false),
    [blocked, block] = useState(false);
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
  const required =
    data.phase === "open" && data.camera && a.status !== "submitted";
  function reportCamera(reason: string) {
    if (!reason && !s.flags.camera && s.flags.cameraActive === true) return;
    s.flags.camera = !!reason;
    s.flags.cameraReason = reason;
    s.dirty = true;
    void sync();
  }
  const capture = useCapture(required, writing, (reason) => {
    s.flags.cameraActive = !reason;
    s.dirty = true;
    if (!reason && !s.flags.camera) {
      void sync();
      return;
    }
    reportCamera(reason);
  });
  const cameraBlocked = required && !capture.stream;
  const { live, issue } = useCamera(
    writing && data.camera ? data.view : null,
    reportCamera,
    false,
    capture.stream,
  );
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
          draftId: a.draftId,
          events: batch,
          action: more ? "" : action,
          flags: s.flags,
          cameraActive: s.flags.cameraActive === true,
        });
        s.dirty = !!s.again;
        s.events = s.events.filter((e: any) => e.n > d.student.revision);
        s.seq = Math.max(s.seq, d.student.revision);
        if (d.student.locked) s.localLock = false;
        if (!s.events.length) {
          s.warnings = d.student.warnings;
          warn(s.warnings);
        }
        store();
        if (more && !d.student.adminPaused) {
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
        if (
          !d.student ||
          d.student.generation !== a.generation ||
          d.student.draftId !== a.draftId
        ) {
          throw Error("Session unavailable");
        }
        if (
          s.data.phase === "ended" &&
          d.phase === "open" &&
          !s.events.length
        ) {
          location.reload();
          return;
        }
        if (
          s.data.student.adminPaused &&
          !d.student.adminPaused &&
          d.student.status === "writing"
        )
          resume(true);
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
        s.ready = false;
        s.events = [];
        s.paused = false;
        await s.queue;
        await del(key).catch(() => {});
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
        d.student.adminPaused ||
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
        (s.events.length ||
          s.dirty ||
          s.data.phase !== "ended" ||
          Date.now() - (s.lastClosedPoll || 0) > 14000)
      ) {
        s.lastClosedPoll = Date.now();
        sync("", true);
      }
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
  const [dismissed, dismiss] = useState(0);
  const editing =
    writing &&
    !cameraBlocked &&
    ready &&
    !mustResume &&
    !paused &&
    !locked &&
    !a.adminPaused;
  function restrict(e: React.SyntheticEvent) {
    e.preventDefault();
    block(true);
    if (!s.importNotice || Date.now() - s.importNotice > 5000) {
      s.importNotice = Date.now();
      add({ kind: "blockedImport" });
      void sync();
    }
  }
  useEffect(() => {
    if (!editing) {
      cover(false);
      return;
    }
    let timer: number | undefined;
    function hide() {
      if (s.finalizing || s.resuming || timer !== undefined) return;
      cover(true);
      timer = window.setTimeout(() => {
        if (
          !document.hidden &&
          !s.paused &&
          !s.finalizing &&
          s.data.phase === "open" &&
          s.data.student.status === "writing"
        ) {
          add({ kind: "focusLoss" });
          void sync();
        }
      }, 1500);
    }
    function reveal() {
      clearTimeout(timer);
      timer = undefined;
      cover(false);
    }
    window.addEventListener("blur", hide);
    window.addEventListener("focus", reveal);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("blur", hide);
      window.removeEventListener("focus", reveal);
    };
  }, [editing]);
  const done = data.phase === "ended" || a.status === "submitted";
  return (
    <>
      <Header>
        {live ? (
          <b className="danger">● Camera live</b>
        ) : (
          capture.stream && <span>● Camera on</span>
        )}
        <span>
          {a.name} · {a.reg}
        </span>
      </Header>
      <main className="student">
        {writing && capture.stream && (data.view?.failed || issue) && (
          <section className="notice" role="status">
            <b>{cameraReason(data.view?.failed || issue)}</b>
            <p>
              Your camera is on. Retry the video connection without leaving the
              exam.
            </p>
            {data.view?.failed && (
              <button
                onClick={async () => {
                  try {
                    await api("signal", {
                      key: data.view.key,
                      role: "student",
                      retry: true,
                    });
                    await sync("", true);
                  } catch (e: any) {
                    fail(e.message);
                  }
                }}
              >
                Retry connection
              </button>
            )}
          </section>
        )}
        {a.messages?.some((x: any) => x.time > dismissed) && (
          <section className="notice adminMessages" aria-label="Admin messages">
            <div className="messageHeading">
              <b>Admin messages</b>
              <button
                type="button"
                aria-label="Close messages"
                onClick={() => dismiss(a.messages.at(-1).time)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <div
              className="messageList"
              role="status"
              key={a.messages.at(-1).time}
            >
              {a.messages
                .filter((m: any) => m.time > dismissed)
                .reverse()
                .map((m: any, i: number) => (
                  <div className="messageItem" key={i}>
                    <time dateTime={new Date(m.time).toISOString()}>
                      {time(m.time)}
                    </time>
                    <p>{m.text}</p>
                  </div>
                ))}
            </div>
          </section>
        )}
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
        ) : a.adminPaused ? (
          <section className="card">
            <h2>Paused by administrator</h2>
            <p>
              Keep this page open. You can resume when the administrator
              releases your attempt.
            </p>
          </section>
        ) : cameraBlocked && (writing || capture.problem || capture.pending) ? (
          <section className="card">
            <h2>
              {capture.problem
                ? cameraReason(capture.problem)
                : "Camera required"}
            </h2>
            <p>
              Allow camera access in your browser’s site settings. Keep your
              camera on to write. Your draft is preserved.
            </p>
            <button disabled={capture.pending} onClick={capture.open}>
              {capture.pending ? "Waiting for permission…" : "Retry camera"}
            </button>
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
            <small>{data.count} LONG-ANSWER QUESTION</small>
            <h2>{data.title}</h2>
            <h3>Before you begin</h3>
            <ol>
              <li>
                Write independently. Do not use Gemini or other AI assistants.
                Pasting and dropping text are disabled. Focus changes and large
                edits may be reviewed.
              </li>
              {data.instructions.map((x: string) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
            <p>
              {data.camera
                ? "Camera access is required. Your camera stays on during the exam, even when the supervisor switches tabs. No audio or video is recorded."
                : "Camera monitoring is off."}
            </p>
            {data.phase === "waiting" ? (
              <div className="notice">
                <Clock3 /> Waiting for the administrator to start
              </div>
            ) : cameraBlocked ? (
              <button onClick={capture.open}>Enable camera</button>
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
            {covered && (
              <section className="card" role="status">
                <h2>Return to the exam</h2>
                <p>Close any open panels to continue writing.</p>
                <button
                  onClick={() => {
                    if (document.hasFocus()) cover(false);
                  }}
                >
                  Show exam
                </button>
              </section>
            )}
            <section className="card" hidden={covered}>
              {answers.length > 1 && (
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
              )}
              <h3>Question {q + 1}</h3>
              <p
                className="prompt"
                onCopy={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
              >
                {data.questions[q]}
              </p>
              <p role="status">
                {blocked
                  ? "Paste or drop blocked. Type your answer directly."
                  : "Write independently. AI assistants and pasted answers are not allowed."}
              </p>
              <textarea
                aria-label="Answer"
                onPaste={restrict}
                onDrop={restrict}
                onBeforeInput={(e) => {
                  if (
                    /^(insertFromPaste|insertFromDrop)/.test(
                      (e.nativeEvent as InputEvent).inputType,
                    )
                  )
                    restrict(e);
                }}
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
                          "Submit your essay? You cannot edit after submitting.",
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
      <Organizer />
    </>
  );
}
function Roster({ rows, closed, reload, reset }: any) {
  const [people, setPeople] = useState<any[]>(),
    [form, setForm] = useState<any>(),
    [query, search] = useState(""),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  async function refresh() {
    try {
      setPeople((await api("roster")).candidates);
      fail("");
    } catch (e: any) {
      fail(e.message);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function save(body: any) {
    setBusy(true);
    try {
      await api("roster", body);
      setForm(null);
      search("");
      await Promise.all([refresh(), reload()]);
    } catch (e: any) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  }
  const used = rows.some((a: any) => a.reg === form?.previous);
  return (
    <div className="roster">
      <h3>Candidate list {people && "(" + people.length + ")"}</h3>
      {error && <p role="alert">{error}</p>}
      {form && !closed ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save(form);
          }}
        >
          <label>
            Name
            <input
              required
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>
            Registration code
            <input
              required
              disabled={used}
              maxLength={48}
              pattern="[A-Z0-9_\-]+"
              value={form.reg}
              onChange={(e) =>
                setForm({ ...form, reg: e.target.value.toUpperCase() })
              }
            />
          </label>
          {used && <p>Reset the attempt before changing this code.</p>}
          <div className="actions">
            <button disabled={busy}>Save candidate</button>
            <button
              type="button"
              className="light"
              disabled={busy}
              onClick={() => {
                setForm(null);
                fail("");
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <input
            type="search"
            placeholder="Search by name or code"
            aria-label="Search candidates"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="actions">
            {!closed && (
              <button
                onClick={() => setForm({ action: "add", name: "", reg: "" })}
              >
                Add candidate
              </button>
            )}
            <button className="light" onClick={refresh}>
              Refresh list
            </button>
          </div>
          {people
            ?.filter((c) =>
              (c.name + " " + c.reg)
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
            )
            .map(({ name, reg }) => {
              const a = rows.find((r: any) => r.reg === reg);
              const original = { previous: reg, original: name, reg, name };
              return (
                <div className="row" key={reg}>
                  <b>{name}</b>
                  <span>{reg}</span>
                  <span>{a ? a.status : "Not joined"}</span>
                  <div className="actions">
                    {!closed && (
                      <button
                        className="light"
                        onClick={() => setForm({ ...original, action: "edit" })}
                      >
                        Edit
                      </button>
                    )}
                    {a && (
                      <button className="light" onClick={() => reset(a)}>
                        Reset attempt
                      </button>
                    )}
                    <button
                      className="light"
                      disabled={busy}
                      onClick={() => {
                        const label = name + " (" + reg + ")";
                        if (a) {
                          const confirmation = prompt(
                            "Delete " +
                              label +
                              " from the candidate list and permanently erase their attempt, answers, submission and device access? This cannot be undone. Type " +
                              reg +
                              " to confirm.",
                          );
                          if (confirmation !== reg) return;
                          void save({
                            ...original,
                            action: "remove",
                            attemptId: a.attemptId,
                            confirmation,
                          });
                        } else if (
                          confirm(
                            "Delete " +
                              label +
                              " from the candidate list? They will no longer be able to sign in.",
                          )
                        )
                          void save({ ...original, action: "remove" });
                      }}
                    >
                      Delete candidate
                    </button>
                  </div>
                </div>
              );
            })}
        </>
      )}
    </div>
  );
}

function CameraTile({ person, view, attemptInfo }: any) {
  const [large, enlarge] = useState(false);
  const card = useRef<HTMLElement>(null);
  function toggleSize() {
    enlarge(!large);
    requestAnimationFrame(() =>
      card.current?.scrollIntoView({ block: "nearest" }),
    );
  }

  const { video, live, direct, issue } = useCamera(view, () => {}, true);
  const status =
    person.flags.camera &&
    ["permission", "stopped", "busy", "missing", "unsupported"].includes(
      person.flags.cameraReason,
    )
      ? cameraReason(person.flags.cameraReason)
      : person.status !== "writing"
        ? person.status
        : !person.online
          ? "Offline"
          : view?.failed || issue
            ? cameraReason(view?.failed || issue)
            : live
              ? "Live"
              : direct
                ? "Connecting · No TURN"
                : "Connecting…";
  return (
    <article ref={card} className={"tile attempt" + (large ? " enlarged" : "")}>
      <button
        className="frame"
        aria-label={(large ? "Shrink " : "Enlarge ") + person.name}
        aria-pressed={large}
        onClick={toggleSize}
      >
        <video
          ref={video}
          muted
          autoPlay
          playsInline
          aria-label={person.name}
        />
      </button>
      <div className="tileBody">
        <div className="feedLine">
          <span className={status === "Live" ? "streaming" : ""}>{status}</span>
          <button className="light" onClick={toggleSize}>
            {large ? "Shrink" : "Enlarge"}
          </button>
        </div>
        {attemptInfo(person, true)}
      </div>
    </article>
  );
}
function Monitoring({ rows, enabled, phase, toggle, attemptInfo }: any) {
  const [feeds, setFeeds] = useState<any>({}),
    [error, fail] = useState(""),
    [retry, restart] = useState(0);
  useEffect(() => {
    if (!enabled || phase !== "open") return;
    const room = crypto.randomUUID();
    let done = false,
      timer: any,
      cache: any = {};
    const stop = () => api("monitor", { room, stop: true }).catch(() => {});
    async function refresh() {
      try {
        const known = Object.fromEntries(
          Object.values(cache).map((v: any) => [v.key, v.version]),
        );
        const { views } = await api("monitor", { room, known });
        if (done) {
          void stop();
          return;
        }
        const next: any = {};
        for (const v of views) {
          const prev = cache[v.reg];
          next[v.reg] =
            prev?.key === v.key && prev.version === v.version
              ? { ...prev, ...v }
              : v;
        }
        cache = next;
        setFeeds(next);
        fail("");
      } catch (e: any) {
        if (!done) fail(e.message);
      }
      if (!done) timer = setTimeout(refresh, 2500);
    }
    void refresh();
    return () => {
      done = true;
      clearTimeout(timer);
      void stop();
    };
  }, [enabled, phase, retry]);
  if (phase !== "open")
    return <p>Live monitoring is available while the exam is open.</p>;
  if (!enabled)
    return (
      <div>
        <p>
          Enabling cameras requires every candidate to keep their camera on to
          write. Audio is off.
        </p>
        <button onClick={toggle}>Enable cameras</button>
      </div>
    );
  return (
    <>
      <div className="bar">
        <h3>
          Monitoring · {rows.filter((a: any) => a.status === "writing").length}{" "}
          writing
        </h3>
        <button
          className="light"
          onClick={() => {
            setFeeds({});
            restart((n) => n + 1);
          }}
        >
          Reconnect all
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!rows.length && <p>Video tiles will appear here as candidates join.</p>}
      <div className="cameras">
        {[...rows]
          .sort(
            (a, b) =>
              Number(b.status === "writing") - Number(a.status === "writing"),
          )
          .map((a: any) => (
            <CameraTile
              key={a.attemptId}
              person={a}
              attemptInfo={attemptInfo}
              view={a.status === "writing" && a.online ? feeds[a.reg] : null}
            />
          ))}
      </div>
    </>
  );
}

const attemptFlags: Record<string, (a: any) => boolean> = {
  Warnings: (a) => a.warnings > 0,
  Locked: (a) => a.locked,
  "Admin pause": (a) => a.adminPaused,
  "Camera issue": (a) => a.flags.camera,
  "No fullscreen": (a) => a.flags.fullscreen,
  "Focus lost": (a) => a.focusLoss > 0,
  "Paste/drop blocked": (a) => a.blockedImport > 0,
  "Large edits": (a) => a.largeEdits > 0,
  "Late sync": (a) => a.late,
  "Device request": (a) => !!a.request,
};
const hasFlag = (a: any) =>
  Object.values(attemptFlags).some((check) => check(a));
const flagOptions: Record<string, (a: any) => boolean> = {
  Flagged: hasFlag,
  "No flags": (a) => !hasFlag(a),
  ...attemptFlags,
};
const statusOptions: Record<string, (a: any) => boolean> = {
  Ready: (a) => a.status === "ready",
  Writing: (a) => a.status === "writing" && !a.locked && !a.adminPaused,
  Paused: (a) => a.adminPaused && a.status !== "submitted",
  Locked: (a) => a.locked && a.status !== "submitted",
  "Not submitted": (a) => a.status !== "submitted",
  Submitted: (a) => a.status === "submitted",
  "Auto-submitted": (a) => a.status === "submitted" && a.auto,
  "Manually submitted": (a) => a.status === "submitted" && !a.auto,
};
function Dashboard({ init }: { init: any }) {
  const [d, setD] = useState(init),
    [detail, show] = useState<any>(),
    [error, fail] = useState(""),
    [watching, watch] = useState("");
  const { video, live, direct } = useCamera(
    d.camera && watching === d.view?.reg ? d.view : null,
    () => {},
    true,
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
        "Verified this candidate independently? Unsynced work on their previous device cannot transfer.",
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
  const [list, setList] = useState(false),
    [monitor, monitoring] = useState(false);
  const [recipient, compose] = useState<any>(),
    [message, setMessage] = useState(""),
    [sending, busy] = useState(false),
    [search, filter] = useState("");
  const [presence, setPresence] = useState("All"),
    [stage, setStage] = useState(""),
    [flag, setFlag] = useState("");
  const query = search.trim().toLowerCase();
  const activeFilters = !!(query || stage || flag || presence !== "All");
  const matches = rows.filter(
    (a) =>
      (presence === "All" || a.online === (presence === "Online")) &&
      (!stage || statusOptions[stage](a)) &&
      (!flag || flagOptions[flag](a)) &&
      (a.name + " " + a.reg).toLowerCase().includes(query),
  );
  function clearFilters() {
    filter("");
    setPresence("All");
    setStage("");
    setFlag("");
  }
  async function manage(a: any, action: string) {
    busy(true);
    try {
      await api("control", {
        action,
        reg: a.reg,
        attemptId: a.attemptId,
        message: action === "message" ? message : undefined,
      });
      if (action === "message") compose(null);
      await reload();
    } catch (e: any) {
      alert(e.message);
    } finally {
      busy(false);
    }
  }
  const [exporting, setExporting] = useState("");
  function saveFile(bytes: Uint8Array, filename: string, type: string) {
    const url = URL.createObjectURL(
      new Blob([new Uint8Array(bytes)], {
        type: type,
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function downloadExcel() {
    if (exporting) return;
    setExporting("excel");
    try {
      const [{ workbook }, { candidates }, snapshot] = await Promise.all([
        import("./workbook"),
        api("roster"),
        api("dashboard"),
      ]);
      const all = new Map<string, any>(candidates.map((c: any) => [c.reg, c]));
      for (const a of snapshot.rows) all.set(a.reg, a);
      // Older attempts predate stored word counts.
      const legacy = snapshot.rows.filter(
        (a: any) => a.saved && a.words == null,
      );
      for (let i = 0; i < legacy.length; i += 8) {
        const batch = await api("export", {
          ids: legacy.slice(i, i + 8).map((a: any) => a.attemptId),
        });
        for (const f of batch.files)
          all.get(f.reg).words = f.answers
            .join(" ")
            .trim()
            .split(/\s+/)
            .filter(Boolean).length;
      }
      const date = (v?: number) => (v ? new Date(v) : null);
      const headers = [
        "Registration code",
        "Name",
        "Status",
        "Word count",
        "Warnings",
        "Flags",
        "Connection",
        "Signed in (IST)",
        "Estimated sign-in",
        "Started (IST)",
        "Last seen (IST)",
        "Last saved (IST)",
        "Submitted (IST)",
        "Elapsed minutes",
        "Submission type",
        "Locked",
        "Admin paused",
        "Focus losses",
        "Blocked paste/drop",
        "Large edits",
        "Camera issue",
        "No fullscreen",
        "Late sync",
        "Device request",
        "Device changes",
        "Revisions",
        "Previous closure (IST)",
        "Exam opened (IST)",
        "Exam closed (IST)",
        "Exported (IST)",
      ];
      const records = Array.from(all.values(), (a) => {
        const yes = (v: any) => (v ? "Yes" : "No");
        const common = [
          date(snapshot.started),
          date(snapshot.end),
          date(snapshot.now),
        ];
        if (!a.attemptId)
          return [
            a.reg,
            a.name,
            "Not joined",
            0,
            0,
            ...Array(headers.length - 5 - common.length).fill(null),
            ...common,
          ];
        const state =
          a.status === "submitted"
            ? "Submitted"
            : a.locked
              ? "Locked"
              : a.adminPaused
                ? "Paused"
                : a.status === "writing"
                  ? "Writing"
                  : "Ready";
        const flags = Object.keys(attemptFlags)
          .filter((k) => attemptFlags[k](a))
          .join(", ");
        return [
          a.reg,
          a.name,
          state,
          a.words ?? 0,
          a.warnings,
          flags || "None",
          a.online ? "Online" : "Offline",
          date(a.login),
          yes(!a.joined),
          date(a.began),
          date(a.seen),
          date(a.saved),
          date(a.submitted),
          Math.max(
            0,
            Math.floor(((a.submitted || snapshot.now) - a.login) / 60000),
          ),
          a.submitted ? (a.auto ? "Automatic" : "Manual") : null,
          yes(a.locked),
          yes(a.adminPaused),
          a.focusLoss || 0,
          a.blockedImport || 0,
          a.largeEdits || 0,
          a.flags.camera ? cameraReason(a.flags.cameraReason) : "None",
          yes(a.flags.fullscreen),
          yes(a.late),
          yes(a.request),
          a.generation - 1,
          a.revision,
          date(a.lastClosure),
          ...common,
        ];
      });
      saveFile(
        workbook(headers, records),
        "All candidates.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
    } catch (e: any) {
      alert("Excel download failed. " + e.message);
    } finally {
      setExporting("");
    }
  }
  async function downloadAnswers(selection: any[], archive = false) {
    if (exporting || !selection.length) return;
    setExporting(archive ? "zip" : selection[0].attemptId);
    try {
      const files: Record<string, Uint8Array> = {};
      const ids = selection.map((a) => a.attemptId);
      for (let i = 0; i < ids.length; i += 8) {
        const batch = await api("export", { ids: ids.slice(i, i + 8) });
        for (const { reg, name, answers } of batch.files) {
          const clean = (s: string) =>
            Array.from(
              s
                .normalize("NFC")
                .replace(/[^\p{L}\p{M}\p{N} _-]/gu, "_")
                .trim(),
            )
              .slice(0, 45)
              .join("");
          const filename = reg + " - " + clean(name) + ".txt";
          files[filename] = new TextEncoder().encode(answers.join("\n\n"));
        }
      }
      const filename = archive
        ? "Exam answers - " + ids.length + ".zip"
        : Object.keys(files)[0];
      const bytes = archive
        ? (await import("fflate")).zipSync(files, { level: 3 })
        : files[filename];
      saveFile(
        bytes,
        filename,
        archive ? "application/zip" : "text/plain;charset=utf-8",
      );
    } catch (e: any) {
      alert("Download failed. " + e.message);
    } finally {
      setExporting("");
    }
  }
  async function clearAll() {
    const phrase = "CLEAR " + rows.length;
    const confirmation = prompt(
      "Permanently delete all " +
        rows.length +
        " attempts, including answers, submissions, warnings and device access? The candidate list stays. This cannot be undone. Type " +
        phrase +
        " to confirm.",
    );
    if (confirmation !== phrase) return;
    try {
      await api("control", {
        action: "clear",
        confirmation,
        ids: rows.map((a) => a.attemptId),
      });
      show(null);
      watch("");
      await reload();
    } catch (e: any) {
      alert(e.message);
    }
  }
  async function reset(a: any) {
    if (
      !confirm(
        "Reset " +
          a.name +
          " (" +
          a.reg +
          ")? This permanently deletes their answers, submission, warnings, locks and device access. They stay on the candidate list and can sign in again. This cannot be undone.",
      )
    )
      return;
    try {
      await api("control", {
        action: "reset",
        reg: a.reg,
        attemptId: a.attemptId,
        confirmed: true,
      });
      if (watching === a.reg) watch("");
      await reload();
    } catch (e: any) {
      alert(e.message);
    }
  }
  function attemptInfo(a: any, inGrid = false) {
    return (
      <>
        <div className="identity">
          <b>{a.name}</b>
          <p>{a.reg}</p>
          <span className={a.online ? "online" : ""}>
            {a.online ? "● Online" : "○ Offline"}
          </span>{" "}
          ·{" "}
          {a.status === "submitted"
            ? a.auto
              ? "Auto-submitted"
              : "Submitted"
            : a.adminPaused
              ? "Paused"
              : a.status}
        </div>
        <dl className="timings">
          {[
            ["Signed in", (a.joined ? "" : "≈ ") + time(a.login)],
            [
              "Elapsed",
              Math.max(
                0,
                Math.floor(((a.submitted || d.now) - a.login) / 60000),
              ) + " min",
            ],
            ["Started", time(a.began)],
            ["Last seen", time(a.seen)],
            ["Last save", time(a.saved)],
            ["Submitted", time(a.submitted)],
            ["Words", a.words ?? (a.saved ? "—" : 0)],
            ["Revisions", a.revision],
            ["Device changes", a.generation - 1],
          ].map(([label, value]) => (
            <div
              key={label}
              title={
                label === "Signed in"
                  ? new Date(a.login).toLocaleString("en-US", { hour12: true })
                  : undefined
              }
            >
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="marks">
          <b>{a.warnings} warnings</b>
          {!!a.focusLoss && <span>Focus lost × {a.focusLoss}</span>}
          {!!a.blockedImport && (
            <span>Paste/drop blocked × {a.blockedImport}</span>
          )}
          {!!a.largeEdits && <span>Large edits × {a.largeEdits}</span>}
          {a.locked && <span>Locked</span>}
          {a.adminPaused && <span>Admin pause</span>}
          {a.late && <span>Late sync</span>}
          {a.flags.camera && <span>{cameraReason(a.flags.cameraReason)}</span>}
          {a.flags.fullscreen && <span>No fullscreen</span>}
          {a.request && <span>Device requested</span>}
          {!hasFlag(a) && <p>No flags</p>}
        </div>
        <div className="actions">
          {a.status !== "submitted" && (
            <>
              <button
                className="light"
                onClick={() => manage(a, a.adminPaused ? "resume" : "pause")}
              >
                {a.adminPaused ? "Resume" : "Pause"}
              </button>
              <button
                className="light"
                onClick={() => {
                  compose(a);
                  setMessage("");
                }}
              >
                Message
              </button>
            </>
          )}
          {a.request && (
            <>
              Request from {a.request}
              <button onClick={() => control("transfer", a.reg)}>
                Approve device
              </button>
              <button className="light" onClick={() => control("deny", a.reg)}>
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
          {!inGrid &&
            a.online &&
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
                  ...(await api("review?reg=" + encodeURIComponent(a.reg))),
                  name: a.name,
                });
              } catch (e: any) {
                fail(e.message);
              }
            }}
          >
            Review
          </button>
          <button
            className="light"
            title="Download the latest saved answer"
            disabled={!!exporting}
            onClick={() => downloadAnswers([a])}
          >
            <Download size={16} />
            {exporting === a.attemptId ? "Preparing…" : "Download TXT"}
          </button>
          {
            <button className="light" onClick={() => reset(a)}>
              Reset attempt
            </button>
          }
        </div>
      </>
    );
  }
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
              <>
                <b>Closed at {time(d.end)}</b>
                <button
                  onClick={() => {
                    if (
                      confirm(
                        "Reopen the exam? Automatically submitted candidates can continue with saved answers. Manually submitted essays stay final.",
                      )
                    )
                      control("reopen");
                  }}
                >
                  <Play />
                  Reopen exam
                </button>
              </>
            )}
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="stats">
          {["Joined", "Online", "Locked", "Submitted"].map((l, i) => (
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
                    ? cameraReason(d.view.failed)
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
            {direct && (
              <p>
                {live
                  ? "Direct camera connection"
                  : "Relay unavailable. Trying a direct camera connection."}
              </p>
            )}
            <video ref={video} muted autoPlay playsInline />
          </section>
        )}
        <section className="table">
          <div className="actions">
            <button
              className={list || monitor ? "light" : ""}
              onClick={() => {
                monitoring(false);
                setList(false);
              }}
            >
              Attempts
            </button>
            <button
              className={list ? "" : "light"}
              onClick={() => {
                monitoring(false);
                setList(true);
              }}
            >
              Candidate list
            </button>
            <button
              className={monitor ? "" : "light"}
              onClick={() => {
                watch("");
                setList(false);
                monitoring(true);
              }}
            >
              <Video /> Monitoring
            </button>
          </div>
          {monitor ? (
            <Monitoring
              attemptInfo={attemptInfo}
              rows={rows}
              enabled={d.camera}
              phase={d.phase}
              toggle={() => control("camera")}
            />
          ) : list ? (
            <Roster
              rows={rows}
              closed={d.phase === "ended"}
              reload={reload}
              reset={reset}
            />
          ) : (
            <>
              <div className="bar attemptTools">
                <input
                  aria-label="Search attempts"
                  type="search"
                  placeholder="Search by name or code"
                  value={search}
                  onChange={(e) => filter(e.target.value)}
                />
                <select
                  aria-label="Attempt status"
                  value={stage}
                  onChange={(e) => setStage(e.target.value)}
                >
                  <option value="">All statuses</option>
                  {Object.keys(statusOptions).map((label) => (
                    <option key={label}>{label}</option>
                  ))}
                </select>
                <select
                  aria-label="Attempt flags"
                  value={flag}
                  onChange={(e) => setFlag(e.target.value)}
                >
                  <option value="">All flags</option>
                  {Object.keys(flagOptions).map((label) => (
                    <option key={label}>{label}</option>
                  ))}
                </select>
                <button
                  className="light"
                  onClick={downloadExcel}
                  disabled={!!exporting}
                  title="Full roster, including candidates who have not joined"
                >
                  <Download size={16} />
                  {exporting === "excel"
                    ? "Preparing Excel…"
                    : "Download Excel (all)"}
                </button>
                <button
                  disabled={!!exporting || !matches.length}
                  title="One text file per matching candidate, including saved drafts"
                  onClick={() => downloadAnswers(matches, true)}
                >
                  <Download size={16} />
                  {exporting === "zip"
                    ? "Preparing ZIP…"
                    : "Download ZIP (" + matches.length + ")"}
                </button>
                {rows.length > 0 && (
                  <button
                    className="light"
                    disabled={d.phase === "open" || activeFilters}
                    title={
                      activeFilters
                        ? "Clear filters before deleting all attempts"
                        : "Close the exam before clearing all attempts"
                    }
                    onClick={clearAll}
                  >
                    Clear all attempts ({rows.length})
                  </button>
                )}
              </div>
              <div className="filterBar">
                <div role="group" aria-label="Connection status">
                  {["All", "Online", "Offline"].map((label) => (
                    <button
                      key={label}
                      aria-pressed={presence === label}
                      onClick={() => setPresence(label)}
                    >
                      {label}{" "}
                      <span>
                        {
                          rows.filter(
                            (a) =>
                              label === "All" ||
                              a.online === (label === "Online"),
                          ).length
                        }
                      </span>
                    </button>
                  ))}
                </div>
                <span role="status">
                  Showing {matches.length} of {rows.length}
                </span>
                {activeFilters && (
                  <button className="light" onClick={clearFilters}>
                    <X size={15} />
                    Clear filters
                  </button>
                )}
              </div>
              <p className="keynote">
                Elapsed time runs from sign-in to submission. ≈ Estimated
                sign-in · — Unavailable
                {d.phase === "open"
                  ? " · Close the exam to clear all attempts."
                  : ""}
              </p>
              {!rows.length ? (
                <p>Candidates will appear here when they sign in.</p>
              ) : !matches.length ? (
                <p>No attempts match these filters.</p>
              ) : (
                matches.map((a) => (
                  <div className="row attempt" key={a.attemptId}>
                    {attemptInfo(a)}
                  </div>
                ))
              )}
            </>
          )}{" "}
        </section>
        {recipient && (
          <div className="overlay">
            <form
              role="dialog"
              aria-label="Private message"
              className="card private"
              onSubmit={(e) => {
                e.preventDefault();
                void manage(recipient, "message");
              }}
            >
              <h3>
                Message {recipient.name} · {recipient.reg}
              </h3>
              <textarea
                autoFocus
                required
                aria-label="Private message text"
                placeholder="Write a private message…"
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
              <div className="actions">
                <button disabled={sending || !message.trim()}>
                  Send message
                </button>
                <button
                  className="light"
                  type="button"
                  onClick={() => compose(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}
        {detail && (
          <div className="overlay">
            <section className="card">
              <button className="light" onClick={() => show(null)}>
                <ChevronLeft />
                Back
              </button>
              <h2>{detail.name}</h2>
              {detail.messages?.length > 0 && (
                <>
                  <h3>Recent admin messages</h3>
                  {detail.messages.map((m: any, i: number) => (
                    <p key={i}>
                      {time(m.time)} · {m.text}
                    </p>
                  ))}
                </>
              )}
              <h3>Incident history</h3>
              {!detail.incidents.length && <p>No incidents recorded.</p>}
              {detail.incidents.map((x: any, i: number) => (
                <p key={i}>
                  {time(x.time)} · {x.reason}
                </p>
              ))}
              {detail.answers?.map((x: string, i: number) => (
                <article key={i}>
                  <p className="prompt">{detail.questions[i]}</p>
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
      <Organizer />
    </>
  );
}

export default function Portal({ admin }: { admin: boolean }) {
  const [screen, setScreen] = useState<React.ReactNode>(null);
  useEffect(() => {
    let disposed = false,
      timer: number | undefined,
      release: (() => void) | undefined;
    const show = (component: React.ReactNode) => {
      if (!disposed) setScreen(component);
    };
    const retry = () => {
      if (!disposed) timer = window.setTimeout(checkSession, 5000);
    };
    async function checkSession() {
      try {
        const d = await api(admin ? "dashboard" : "me");
        if (disposed) return;
        if (d.pending) {
          show(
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
          retry();
        } else if (admin) show(<Dashboard init={d} />);
        else if (navigator.locks)
          await navigator.locks.request(
            "albab-writing",
            { ifAvailable: true },
            async (lock) => {
              if (disposed) return;
              if (!lock) {
                show(
                  <main className="student">
                    <h2>Exam already open</h2>
                    <p>Close the other exam tab and refresh this page.</p>
                  </main>,
                );
                return;
              }
              show(<Student init={d} />);
              await new Promise<void>((resolve) => {
                release = resolve;
              });
            },
          );
        else show(<Student init={d} />);
      } catch (e: any) {
        if (e.status === 401 || e.status === 403) show(null);
        else {
          show(
            <main className="student">
              <section className="card">
                <h2>
                  {navigator.onLine
                    ? "Exam service unavailable"
                    : "Waiting for connection"}
                </h2>
                <p>
                  Retrying in five seconds. Your saved drafts will stay on this
                  device.
                </p>
              </section>
            </main>,
          );
          retry();
        }
      }
    }
    void checkSession();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      release?.();
    };
  }, [admin]);
  return screen ?? <Login admin={admin} />;
}
