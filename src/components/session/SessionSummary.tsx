"use client";

import { useState } from "react";
import { Award, CheckCircle2, Clock, EyeOff, Loader2, RefreshCcw, Save } from "lucide-react";
import { auth } from "@/lib/firebase";
import { api } from "@/lib/api";
import { formatDurationCompact } from "@/lib/tracex";

interface Props {
  seconds: number;
  interruptions: number;
  beastModeBlocked?: number;
  mode?: "solo" | "group" | "beast" | "microstrict";
  worldId?: string;
  worldName?: string;
  onRestart: () => void;
}

export default function SessionSummary({
  seconds,
  interruptions,
  beastModeBlocked = 0,
  mode = "solo",
  worldId,
  worldName,
  onRestart,
}: Props) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const focusScore = Math.max(0, Math.min(100, Math.round(100 - interruptions * 6 - beastModeBlocked * 5)));

  async function saveSession() {
    if (saving || saved || seconds <= 0) return;
    const user = auth.currentUser;
    if (!user) {
      setError("Sign in again before saving this session.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      const token = await user.getIdToken();
      await api.post(
        "/api/sessions",
        {
          durationSeconds: seconds,
          distractions: interruptions,
          beastModeBlocked,
          focusScore,
          mode,
          worldId: worldId || null,
          worldName: worldName || null,
          endedAt: Date.now(),
        },
        token
      );
      setSaved(true);
    } catch (saveError) {
      console.error("Could not save focus session", saveError);
      setError(saveError instanceof Error ? saveError.message : "Could not save session.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center py-6">
      <section className="tx-card w-full max-w-2xl p-6 sm:p-9">
        <div className="text-center">
          <div
            className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full"
            style={{
              background: "color-mix(in srgb, var(--success), transparent 90%)",
              color: "var(--success)",
            }}
          >
            <Award size={28} />
          </div>
          <p className="tx-eyebrow">{mode === "beast" ? "Beast Report" : "Session summary"}</p>
          <h2 className="mt-2 text-2xl font-semibold sm:text-3xl">Focus session complete</h2>
          <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
            {worldName || "Personal focus space"}
          </p>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border p-4" style={{ background: "var(--background-soft)", borderColor: "var(--border)" }}>
            <Clock size={16} style={{ color: "var(--primary)" }} />
            <p className="mt-2 text-2xl font-semibold tabular-nums">{formatDurationCompact(seconds)}</p>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>Active timer time</p>
          </div>
          <div className="rounded-xl border p-4" style={{ background: "var(--background-soft)", borderColor: "var(--border)" }}>
            <EyeOff size={16} style={{ color: "var(--primary)" }} />
            <p className="mt-2 text-2xl font-semibold tabular-nums">{interruptions}</p>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>Tab-away events</p>
          </div>
          <div className="rounded-xl border p-4" style={{ background: "var(--background-soft)", borderColor: "var(--border)" }}>
            <Award size={16} style={{ color: "var(--primary)" }} />
            <p className="mt-2 text-2xl font-semibold tabular-nums">{focusScore}</p>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>Timer focus score</p>
          </div>
        </div>

        <p className="mt-4 text-[11px] leading-relaxed" style={{ color: "var(--muted)" }}>
          Focus score is computed deterministically from recorded tab-away events while the timer was running.
        </p>

        {error && <p role="alert" className="mt-3 text-xs" style={{ color: "var(--danger)" }}>{error}</p>}

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => void saveSession()}
            disabled={saving || saved || seconds <= 0}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-xs font-semibold text-white disabled:opacity-50"
            style={{ background: "var(--primary)" }}
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : saved ? <CheckCircle2 size={15} /> : <Save size={15} />}
            {saved ? "Saved to history" : saving ? "Saving..." : "Save session"}
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-5 text-xs font-semibold"
            style={{ borderColor: "var(--border)" }}
          >
            <RefreshCcw size={15} /> New session
          </button>
        </div>
      </section>
    </div>
  );
}
