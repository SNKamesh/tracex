"use client";

import { useEffect, useState } from "react";
import { Coffee, EyeOff, Pause, Play, Square, Timer } from "lucide-react";
import AmbientEngine from "./AmbientEngine";
import BeastModeOverlay from "./BeastModeOverlay";
import SessionSummary from "./SessionSummary";
import StudyPlanList from "@/components/StudyPlanList";
import { formatClockTimer, SubscriptionTier, WallpaperPreset } from "@/lib/tracex";

interface Props {
  world: WallpaperPreset;
  tier: SubscriptionTier;
  onExit: () => void;
}

export default function FocusRoom({ world, tier, onExit }: Props) {
  const [running, setRunning] = useState(false);
  const [deepWork, setDeepWork] = useState(true);
  const [autoBreaks, setAutoBreaks] = useState(true);
  const [onBreak, setOnBreak] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [interruptions, setInterruptions] = useState(0);
  const [microBreakNotice, setMicroBreakNotice] = useState(false);
  const [finished, setFinished] = useState(false);
  const [sessionMode, setSessionMode] = useState<"solo" | "beast">("solo");
  const [beastBlocked, setBeastBlocked] = useState(0);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSeconds((value) => {
        const next = value + 1;
        if (autoBreaks && next > 0 && next % 1500 === 0) {
          setOnBreak(true);
          setMicroBreakNotice(true);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, autoBreaks]);

  useEffect(() => {
    const handleVisibility = () => {
      if (running && !onBreak && document.visibilityState === "hidden") {
        setInterruptions((value) => value + 1);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [running, onBreak]);

  if (finished) {
    return (
      <SessionSummary
        seconds={seconds}
        interruptions={interruptions}
        beastModeBlocked={beastBlocked}
        mode={sessionMode}
        worldId={world.id}
        worldName={world.name}
        onRestart={() => {
          setSeconds(0);
          setInterruptions(0);
          setBeastBlocked(0);
          setSessionMode("solo");
          setRunning(false);
          setFinished(false);
          onExit();
        }}
      />
    );
  }

  const focusScore = Math.max(0, Math.min(100, 100 - interruptions * 6));

  return (
    <div className="space-y-5">
      <div
        className="relative overflow-hidden rounded-2xl border p-6 sm:p-8"
        style={{
          borderColor: "var(--border)",
          background: `radial-gradient(circle at 80% 20%, ${world.accent}22, transparent 55%), linear-gradient(135deg, ${world.bgFrom}, ${world.bgTo})`,
          color: "#F2F1EB",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-400">
              Solo focus space · {world.name}
            </p>
            <h2 className="mt-2 font-mono text-5xl font-semibold tabular-nums sm:text-6xl">
              {formatClockTimer(seconds)}
            </h2>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-white/15 bg-black/30 px-3 py-1.5">
              Focus score: {focusScore}
            </span>
            <span className="rounded-full border border-white/15 bg-black/30 px-3 py-1.5">
              {onBreak ? "Break suggested" : deepWork ? "Deep Work" : "Standard"}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setOnBreak(false);
              setMicroBreakNotice(false);
              setRunning((v) => !v);
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-6 text-xs font-semibold text-white"
            style={{ background: "var(--primary)" }}
          >
            {running ? <Pause size={15} /> : <Play size={15} />}
            {running ? "Pause" : seconds > 0 ? "Resume" : "Start focus"}
          </button>
          <button
            type="button"
            disabled={seconds === 0}
            onClick={() => {
              setRunning(false);
              setFinished(true);
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 bg-black/30 px-5 text-xs font-semibold text-white disabled:opacity-40"
          >
            <Square size={14} /> End &amp; Save
          </button>
          <button
            type="button"
            onClick={onExit}
            className="ml-auto text-xs text-neutral-300 hover:text-white"
          >
            Back to lobby
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-4 text-[11px] text-neutral-300">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={deepWork} onChange={(e) => setDeepWork(e.target.checked)} className="accent-[var(--primary)]" />
            Deep Work Mode
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={autoBreaks} onChange={(e) => setAutoBreaks(e.target.checked)} className="accent-[var(--primary)]" />
            Auto micro-breaks (every 25m)
          </label>
          <span className="inline-flex items-center gap-1.5">
            <EyeOff size={13} /> {interruptions} tab-away events
          </span>
        </div>

        {microBreakNotice && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/20 bg-black/40 px-4 py-2.5 text-xs">
            <span className="flex items-center gap-2">
              <Coffee size={14} style={{ color: "var(--primary)" }} />
              25 minutes reached. Consider resting your eyes for 5 minutes.
            </span>
            <button type="button" onClick={() => setMicroBreakNotice(false)} className="underline">
              Dismiss
            </button>
          </div>
        )}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="tx-card p-5">
          <div className="mb-4 flex items-center gap-2">
            <Timer size={16} style={{ color: "var(--primary)" }} />
            <h3 className="text-sm font-semibold">Live Study Plan</h3>
          </div>
          <StudyPlanList compact />
        </section>

        <div className="space-y-5">
          <AmbientEngine allowSupreme={tier === "supreme"} />
          <BeastModeOverlay
            allowed={tier === "pro" || tier === "supreme"}
            onComplete={(report) => {
              setSessionMode("beast");
              setSeconds(report.durationSeconds);
              setBeastBlocked(report.attemptsBlocked);
              setInterruptions((prev) => prev + report.attemptsBlocked);
              setFinished(true);
            }}
          />
        </div>
      </div>
    </div>
  );
}
