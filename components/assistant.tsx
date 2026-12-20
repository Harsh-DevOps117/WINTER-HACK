"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  LoaderCircle,
  Mic,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { RouteMap, type MapTone } from "./route-map";
import type { AssistantResult } from "@/lib/assistant";

const MAX_SECONDS = 15;
const TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
];

function dateText(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${date}T12:00:00+05:30`));
}

export function Assistant({
  variant = "panel",
  voice = false,
  examples = [],
  placeholder = "Ask anything, e.g. Pune to Nashik Road via Kalyan tomorrow",
  autoFocus = false,
  tone = "unknown",
}: {
  variant?: "hero" | "panel";
  voice?: boolean;
  examples?: string[];
  placeholder?: string;
  autoFocus?: boolean;
  tone?: MapTone;
}) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AssistantResult | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [canRecord, setCanRecord] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => {
    setCanRecord(
      voice &&
        typeof window !== "undefined" &&
        "MediaRecorder" in window &&
        Boolean(navigator.mediaDevices?.getUserMedia),
    );
  }, [voice]);
  useEffect(
    () => () => {
      clearInterval(timer.current);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const send = useCallback(async (body: BodyInit, isJson: boolean) => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: isJson ? { "Content-Type": "application/json" } : undefined,
        body,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Something went wrong.");
      setResult(data as AssistantResult);
    } catch (e) {
      setResult(null);
      setError(
        (e as Error).message || "The assistant is unavailable right now.",
      );
    } finally {
      setBusy(false);
    }
  }, []);

  const ask = (text: string) => {
    const q = text.trim();
    if (q.length < 2 || busy) return;
    setQuery(q);
    void send(JSON.stringify({ query: q }), true);
  };

  const stop = () => {
    clearInterval(timer.current);
    if (recorder.current?.state === "recording") recorder.current.stop();
    setRecording(false);
  };

  const record = async () => {
    if (recording) return stop();
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        if (blob.size < 800) return setError("That was too short. Try again.");
        const form = new FormData();
        form.append("audio", blob, "question");
        void send(form, false);
      };
      recorder.current = rec;
      rec.start();
      setRecording(true);
      setSeconds(0);
      const started = Date.now();
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - started) / 1000);
        setSeconds(s);
        if (s >= MAX_SECONDS) stop();
      }, 250);
    } catch {
      setError("Microphone access was blocked. You can type instead.");
    }
  };

  const plan = result?.plan;
  return (
    <div className={`assistant assistant-${variant}`}>
      <form
        className="assistant-box"
        onSubmit={(e) => {
          e.preventDefault();
          ask(query);
        }}
      >
        <label className="sr-only" htmlFor={`ask-${variant}`}>
          Ask Fog Mode
        </label>
        <textarea
          id={`ask-${variant}`}
          rows={variant === "hero" ? 2 : 2}
          value={recording ? "" : query}
          maxLength={400}
          autoFocus={autoFocus}
          placeholder={
            recording
              ? `Listening… ${seconds}s, tap stop when done`
              : placeholder
          }
          disabled={recording}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              ask(query);
            }
          }}
        />
        <div className="assistant-bar">
          <div className="assistant-examples">
            {examples.map((ex) => (
              <button
                type="button"
                key={ex}
                onClick={() => ask(ex)}
                disabled={busy || recording}
              >
                <Sparkles size={13} aria-hidden="true" /> {ex}
              </button>
            ))}
          </div>
          <div className="assistant-actions">
            {canRecord && (
              <button
                type="button"
                className={`assistant-mic ${recording ? "on" : ""}`}
                onClick={record}
                disabled={busy}
                aria-label={
                  recording ? "Stop recording" : "Ask with your voice"
                }
                aria-pressed={recording}
              >
                {recording ? <Square size={14} /> : <Mic size={17} />}
                {recording && (
                  <span className="assistant-wave" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                )}
              </button>
            )}
            <button
              type="submit"
              className="assistant-send"
              disabled={busy || recording || query.trim().length < 2}
              aria-label="Ask"
            >
              {busy ? (
                <LoaderCircle size={17} className="spin" />
              ) : (
                <ArrowUp size={17} />
              )}
            </button>
          </div>
        </div>
      </form>

      <div className="assistant-output" aria-live="polite">
        {error && <p className="assistant-error">{error}</p>}
        {busy && !result && (
          <p className="assistant-thinking">
            <LoaderCircle size={15} className="spin" /> Thinking about your
            journey…
          </p>
        )}
        {result && (
          <div className={`assistant-answer ${busy ? "stale" : ""}`}>
            {result.transcript && (
              <p className="assistant-heard">
                You said: <q>{result.transcript}</q>
              </p>
            )}
            <p className="assistant-reply">{result.reply}</p>
            {plan && (plan.from || plan.to) && (
              <ol className="assistant-plan" aria-label="Your journey">
                {[
                  ["From", plan.from, false],
                  ["Change at", plan.via, plan.viaSuggested],
                  ["To", plan.to, false],
                ].map(([label, s, suggested]) => (
                  <li key={label as string} className={s ? "" : "missing"}>
                    <small>
                      {label as string}
                      {suggested ? " · suggested" : ""}
                    </small>
                    <strong>
                      {s ? (s as { name: string }).name : "Not sure yet"}
                    </strong>
                    {s && <code>{(s as { code: string }).code}</code>}
                  </li>
                ))}
                <li className="assistant-date">
                  <small>Date</small>
                  <strong>{dateText(plan.date)}</strong>
                </li>
              </ol>
            )}
            {result.path && (
              <RouteMap
                path={result.path}
                tone={tone}
                height={variant === "hero" ? 260 : 240}
              />
            )}
            <div className="assistant-foot">
              {result.action && (
                <Link href={result.action.href} className="assistant-cta">
                  {result.action.label} <ArrowRight size={15} />
                </Link>
              )}
              <span className="assistant-engine">
                {result.engine === "groq"
                  ? "Understood with AI on Groq"
                  : "Understood offline"}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AssistantLauncher({ voice }: { voice: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const show = useCallback(() => {
    dialog.current?.showModal();
    setOpen(true);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show]);
  return (
    <>
      <button type="button" className="ask-launcher" onClick={show}>
        <Sparkles size={15} aria-hidden="true" />
        <span>Ask Fog Mode</span>
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>
      <dialog
        ref={dialog}
        className="ask-dialog"
        aria-label="Ask Fog Mode"
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      >
        <div className="ask-dialog-inner">
          <header>
            <div>
              <strong>Ask Fog Mode</strong>
              <small>
                Type or speak in English or Hindi. Plans open a real search;
                status answers use only your tracked data.
              </small>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
            >
              <X size={18} />
            </button>
          </header>
          {open && (
            <Assistant
              voice={voice}
              autoFocus
              examples={[
                "Will I make my connection?",
                "Pune to Nashik Road via Kalyan tomorrow",
              ]}
            />
          )}
        </div>
      </dialog>
    </>
  );
}
