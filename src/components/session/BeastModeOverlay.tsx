"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ShieldAlert, Unlock } from "lucide-react";
import Button from "@/components/Button";
import { formatClockTimer } from "@/lib/tracex";

const DURATIONS = [15, 30, 45, 60, 90] as const;

type Props = {
  allowed: boolean;
  onComplete: (report: {
    durationSeconds: number;
    attemptsBlocked: number;
    focusScore: number;
  }) => void;
};

export default function BeastModeOverlay({ allowed, onComplete }: Props) {
  const [minutes, setMinutes] = useState<number>(30);
  const [active, setActive] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [attempts, setAttempts] = useState<Array<{ at: string; reason: string }>>([]);
  const [holdProgress, setHoldProgress] = useState(0);
  const [showEmergency, setShowEmergency] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState("");
  const [report, setReport] = useState<{
    durationSeconds: number;
    attemptsBlocked: number;
    focusScore: number;
  } | null>(null);

  const holdTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const elapsedRef = useRef(0);
  const remainingRef = useRef(0);
  const attemptsRef = useRef<Array<{ at: string; reason: string }>>([]);
  const finishingRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  function startBeastMode() {
    const total = minutes * 60;
    elapsedRef.current = 0;
    remainingRef.current = total;
    attemptsRef.current = [];
    finishingRef.current = false;
    setRemaining(total);
    setElapsed(0);
    setAttempts([]);
    setReport(null);
    setShowEmergency(false);
    setRecoveryInput("");
    setActive(true);
    window.setTimeout(() => {
      containerRef.current?.requestFullscreen?.().catch(() => {});
    }, 100);
  }

  function finishBeastMode() {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setActive(false);
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    const finalElapsed = elapsedRef.current;
    const finalAttempts = attemptsRef.current.length;
    const score = Math.max(0, Math.min(100, 100 - finalAttempts * 8));
    const nextReport = {
      durationSeconds: Math.max(1, finalElapsed),
      attemptsBlocked: finalAttempts,
      focusScore: score,
    };
    setReport(nextReport);
    onCompleteRef.current(nextReport);
  }

  useEffect(() => {
    if (!active) return;
    const interval = window.setInterval(() => {
      elapsedRef.current += 1;
      remainingRef.current = Math.max(0, remainingRef.current - 1);
      setElapsed(elapsedRef.current);
      setRemaining(remainingRef.current);
      if (remainingRef.current === 0) {
        window.clearInterval(interval);
        finishBeastMode();
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const logAttempt = (reason: string) => {
      const nextEntry = { at: new Date().toLocaleTimeString(), reason };
      attemptsRef.current = [nextEntry, ...attemptsRef.current.slice(0, 29)];
      setAttempts(attemptsRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") logAttempt("Tab switch / minimized");
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) logAttempt("Exited fullscreen");
    };
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [active]);

  function beginHold() {
    if (!allowed) return;
    const started = Date.now();
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - started) / 1500) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
        setHoldProgress(0);
        startBeastMode();
      }
    }, 40);
  }

  function cancelHold() {
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    setHoldProgress(0);
  }

  if (active) {
    return (
      <div
        ref={containerRef}
        className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-black p-6 text-white"
      >
        <div className="w-full max-w-lg text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: "var(--primary)" }}>
            Beast Mode Active
          </p>
          <p className="mt-4 font-mono text-6xl font-semibold tabular-nums sm:text-7xl">
            {formatClockTimer(remaining)}
          </p>
          <p className="mt-3 text-xs text-neutral-400">
            Tab switches and fullscreen exits are logged. Browser apps cannot enforce an unbreakable OS lock; use emergency recovery below if needed.
          </p>

          <div className="mt-6 rounded-2xl border border-neutral-800 bg-neutral-950 p-4 text-left">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Distraction attempts logged</span>
              <span className="font-mono text-amber-400">{attempts.length}</span>
            </div>
            {attempts.length > 0 && (
              <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-[11px] text-neutral-400">
                {attempts.map((entry, idx) => (
                  <li key={idx} className="flex justify-between">
                    <span>{entry.reason}</span>
                    <span className="font-mono">{entry.at}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {!showEmergency ? (
            <button
              type="button"
              onClick={() => setShowEmergency(true)}
              className="mt-8 inline-flex items-center gap-1.5 text-xs text-neutral-500 underline underline-offset-4 hover:text-neutral-300"
            >
              <Unlock size={12} /> Emergency recovery exit
            </button>
          ) : (
            <div className="mt-6 rounded-xl border border-neutral-800 bg-neutral-950 p-4">
              <p className="text-xs text-neutral-300">
                Type <strong>EXIT</strong> to end Beast Mode early and view your report.
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                  placeholder="Type EXIT"
                  className="h-9 flex-1 rounded-lg border border-neutral-700 bg-black px-3 text-xs text-white"
                />
                <Button
                  disabled={recoveryInput.trim().toUpperCase() !== "EXIT"}
                  onClick={finishBeastMode}
                >
                  End session
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <section className="tx-card p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <ShieldAlert size={16} style={{ color: "var(--primary)" }} /> Beast Mode
          </h3>
          <p className="mt-1 text-[11px] leading-relaxed" style={{ color: "var(--muted)" }}>
            Fullscreen focus lock with distraction logging and Beast Report. Long-press to activate.
          </p>
        </div>
        {!allowed && (
          <span
            className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
            style={{ borderColor: "var(--border)", color: "var(--muted)" }}
          >
            Pro / Supreme
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {DURATIONS.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setMinutes(d)}
            className="rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums"
            style={{
              borderColor: minutes === d ? "var(--primary)" : "var(--border)",
              color: minutes === d ? "var(--primary)" : "var(--muted)",
              background: minutes === d
                ? "color-mix(in srgb, var(--primary), transparent 90%)"
                : "transparent",
            }}
          >
            {d}m
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={!allowed}
        onMouseDown={beginHold}
        onMouseUp={cancelHold}
        onMouseLeave={cancelHold}
        onTouchStart={beginHold}
        onTouchEnd={cancelHold}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && allowed) startBeastMode();
        }}
        className="relative mt-4 flex h-11 w-full items-center justify-center overflow-hidden rounded-xl text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
        style={{ background: "var(--primary)" }}
      >
        <span
          className="absolute inset-y-0 left-0 bg-black/25 transition-none"
          style={{ width: `${holdProgress}%` }}
        />
        <span className="relative z-10">
          {allowed
            ? `Hold 1.5s to start ${minutes}m Beast Mode`
            : "Upgrade to Pro or Supreme to unlock Beast Mode"}
        </span>
      </button>

      {report && (
        <div
          className="mt-4 rounded-xl border p-3 text-xs"
          style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
        >
          <p className="font-semibold">Beast Report</p>
          <p className="mt-1 tabular-nums" style={{ color: "var(--muted)" }}>
            Duration: {formatClockTimer(report.durationSeconds)} · Attempts logged:{" "}
            {report.attemptsBlocked} · Focus score: {report.focusScore}/100
          </p>
        </div>
      )}

      <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed" style={{ color: "var(--muted)" }}>
        <AlertTriangle size={12} className="mt-0.5 shrink-0" />
        Transparent browser scope: JavaScript enforces fullscreen and logs tab exits; it cannot override OS task switching.
      </p>
    </section>
  );
}
