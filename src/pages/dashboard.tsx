import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  Clock3,
  Flame,
  ShieldAlert,
  Target,
  Trash2,
} from "lucide-react";
import { collection, getDocs } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { api } from "@/lib/api";
import AppShell from "@/components/AppShell";
import Button from "@/components/Button";
import PageHeader from "@/components/PageHeader";
import SectionCard from "@/components/SectionCard";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { formatDurationCompact, localDateKey, timestampMillis } from "@/lib/tracex";

type SavedSession = {
  id: string;
  durationSeconds?: number;
  distractions?: number;
  beastModeBlocked?: number;
  mode?: string;
  worldName?: string | null;
  endedAt?: unknown;
  createdAt?: unknown;
};

type DayRange = 7 | 14 | 30;

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

export default function Dashboard() {
  const { toast } = useToast();
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [completedTasks, setCompletedTasks] = useState(0);
  const [range, setRange] = useState<DayRange>(7);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<SavedSession | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        if (active) {
          setSessions([]);
          setError("Sign in to see your saved study analytics.");
          setLoading(false);
        }
        return;
      }
      try {
        setLoading(true);
        const token = await user.getIdToken();
        const [sessionRes, planSnap] = await Promise.all([
          api.get<{ sessions?: SavedSession[] }>("/api/sessions?limit=200", token),
          getDocs(collection(db, "users", user.uid, "studyPlans")),
        ]);

        if (!active) return;
        const safeSessions = Array.isArray(sessionRes.sessions) ? sessionRes.sessions : [];
        setSessions(safeSessions.filter((s) => Number(s.durationSeconds) > 0));
        setCompletedTasks(planSnap.docs.filter((d) => Boolean(d.data()?.completed)).length);
        setError("");
      } catch (requestError) {
        console.error("Unable to load dashboard analytics", requestError);
        if (active) {
          setError("Could not load saved sessions. Check the TraceX session service.");
        }
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  async function confirmDeleteSession() {
    if (!deleteTarget || !auth.currentUser) return;
    setDeleting(true);
    try {
      const token = await auth.currentUser.getIdToken();
      await api.delete(`/api/sessions?id=${encodeURIComponent(deleteTarget.id)}`, token);
      setSessions((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      toast("Session deleted.", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete session.", "error");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  const analytics = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    start.setDate(start.getDate() - (range - 1));
    start.setHours(0, 0, 0, 0);

    const dailyBuckets = Array.from({ length: range }, (_, idx) => {
      const date = new Date(start);
      date.setDate(start.getDate() + idx);
      return {
        key: localDateKey(date),
        label:
          range === 7
            ? new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date)
            : String(date.getDate()),
        fullLabel: new Intl.DateTimeFormat(undefined, {
          month: "short",
          day: "numeric",
        }).format(date),
        seconds: 0,
      };
    });

    const totalsByDay = new Map<string, number>();
    const weeklyTotals = new Map<string, number>();
    const activeDays = new Set<string>();
    let totalSeconds = 0;
    let beastSeconds = 0;
    let interruptions = 0;

    sessions.forEach((session) => {
      const duration = Math.max(0, Number(session.durationSeconds) || 0);
      const count = Math.max(0, Number(session.distractions) || 0);
      const ts = timestampMillis(session.endedAt) || timestampMillis(session.createdAt);
      totalSeconds += duration;
      interruptions += count;
      if (session.mode === "beast") beastSeconds += duration;

      if (ts > 0) {
        const dt = new Date(ts);
        const key = localDateKey(dt);
        activeDays.add(key);
        totalsByDay.set(key, (totalsByDay.get(key) || 0) + duration);

        const weekStart = new Date(dt);
        weekStart.setDate(dt.getDate() - dt.getDay());
        weekStart.setHours(0, 0, 0, 0);
        const wKey = localDateKey(weekStart);
        weeklyTotals.set(wKey, (weeklyTotals.get(wKey) || 0) + duration);
      }
    });

    dailyBuckets.forEach((bucket) => {
      bucket.seconds = totalsByDay.get(bucket.key) || 0;
    });

    const weeks = Array.from({ length: 4 }, (_, idx) => {
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - now.getDay() - (3 - idx) * 7);
      weekStart.setHours(0, 0, 0, 0);
      const key = localDateKey(weekStart);
      return {
        key,
        label: new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(
          weekStart
        ),
        seconds: weeklyTotals.get(key) || 0,
      };
    });

    const distractionSeconds = Math.min(totalSeconds, interruptions * 60);
    const deepFocusSeconds = Math.max(0, totalSeconds - distractionSeconds);

    const todayKey = localDateKey(now);
    let streak = 0;
    const cursor = new Date(now);
    if (!activeDays.has(todayKey)) cursor.setDate(cursor.getDate() - 1);
    while (streak < 365 && activeDays.has(localDateKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const dailyPeak = Math.max(1, ...dailyBuckets.map((d) => d.seconds));
    const weeklyPeak = Math.max(1, ...weeks.map((w) => w.seconds));

    const lower = search.trim().toLowerCase();
    const filteredSessions = [...sessions]
      .sort(
        (a, b) =>
          (timestampMillis(b.endedAt) || timestampMillis(b.createdAt)) -
          (timestampMillis(a.endedAt) || timestampMillis(a.createdAt))
      )
      .filter((s) =>
        lower
          ? `${s.worldName || ""} ${s.mode || ""}`.toLowerCase().includes(lower)
          : true
      );

    return {
      dailyBuckets,
      dailyPeak,
      weeks,
      weeklyPeak,
      totalSeconds,
      deepFocusSeconds,
      distractionSeconds,
      beastSeconds,
      interruptions,
      streak,
      filteredSessions,
    };
  }, [sessions, range, search]);

  const achievements = [
    { title: "First saved session", detail: "Save one focus session.", unlocked: sessions.length >= 1 },
    { title: "Five focus blocks", detail: "Complete 5 saved sessions.", unlocked: sessions.length >= 5 },
    { title: "Five focused hours", detail: "Reach 5 hours of saved study.", unlocked: analytics.totalSeconds >= 5 * 3600 },
    { title: "Ten tasks completed", detail: "Check off 10 study plan items.", unlocked: completedTasks >= 10 },
    { title: "Seven-day streak", detail: "Study 7 consecutive days.", unlocked: analytics.streak >= 7 },
    { title: "Beast Mode starter", detail: "Finish a Beast Mode session.", unlocked: analytics.beastSeconds > 0 },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Dashboard"
        subtitle="Measured strictly from your saved TraceX sessions and study plans."
        rightSlot={
          <div className="flex gap-1.5" role="group" aria-label="Chart date range">
            {([7, 14, 30] as DayRange[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRange(d)}
                className="rounded-lg border px-3 py-1.5 text-xs font-medium"
                style={{
                  borderColor: range === d ? "var(--primary)" : "var(--border)",
                  color: range === d ? "var(--primary)" : "var(--muted)",
                  background: range === d
                    ? "color-mix(in srgb, var(--primary), transparent 90%)"
                    : "var(--surface)",
                }}
              >
                {d}d
              </button>
            ))}
          </div>
        }
      />

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-xl border px-4 py-3 text-xs"
          style={{ borderColor: "var(--border)", color: "var(--danger)", background: "var(--surface)" }}
        >
          {error}
        </p>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {[
          { label: "Total study", value: formatDurationCompact(analytics.totalSeconds), icon: Clock3 },
          { label: "Deep focus", value: formatDurationCompact(analytics.deepFocusSeconds), icon: BarChart3 },
          { label: "Distraction time", value: formatDurationCompact(analytics.distractionSeconds), icon: Target },
          { label: "Tasks done", value: String(completedTasks), icon: CheckCircle2 },
          { label: "Beast Mode", value: formatDurationCompact(analytics.beastSeconds), icon: ShieldAlert },
          { label: "Streak", value: `${analytics.streak}d`, icon: Flame },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="tx-card p-4">
            <div className="flex items-center justify-between text-[11px]" style={{ color: "var(--muted)" }}>
              <span>{label}</span>
              <Icon size={14} style={{ color: "var(--primary)" }} />
            </div>
            <p className="mt-2.5 text-xl font-semibold tabular-nums">{loading ? "—" : value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <SectionCard
          title={`Daily study (${range} days)`}
          description="Local timezone daily totals from saved session records."
        >
          {loading ? (
            <p className="py-12 text-center text-xs" style={{ color: "var(--muted)" }}>
              Loading saved sessions...
            </p>
          ) : sessions.length === 0 ? (
            <div className="py-10 text-center">
              <Clock3 className="mx-auto" style={{ color: "var(--muted)" }} size={26} />
              <p className="mt-3 text-sm font-semibold">No saved sessions yet</p>
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                Start a study session and save it to populate real analytics.
              </p>
              <Button className="mt-4" onClick={() => window.location.assign("/sessions")}>
                Start a focus session <ArrowRight size={14} />
              </Button>
            </div>
          ) : (
            <div
              className="grid items-end gap-1.5 pt-3"
              style={{ gridTemplateColumns: `repeat(${range}, minmax(0, 1fr))` }}
            >
              {analytics.dailyBuckets.map((day) => (
                <div
                  key={day.key}
                  title={`${day.fullLabel}: ${formatDurationCompact(day.seconds)}`}
                  className="flex min-w-0 flex-col items-center gap-1.5"
                >
                  {range <= 14 && (
                    <span className="text-[9px] tabular-nums" style={{ color: "var(--muted)" }}>
                      {day.seconds ? formatDurationCompact(day.seconds) : ""}
                    </span>
                  )}
                  <div
                    className="flex h-36 w-full items-end rounded-t-md"
                    style={{ background: "var(--background-soft)" }}
                  >
                    <div
                      className="w-full rounded-t-md transition-all"
                      style={{
                        height: day.seconds
                          ? `${Math.max(6, (day.seconds / analytics.dailyPeak) * 100)}%`
                          : "2px",
                        background: "var(--primary)",
                        opacity: day.seconds ? 1 : 0.18,
                      }}
                    />
                  </div>
                  <span className="truncate text-[9px]" style={{ color: "var(--muted)" }}>
                    {range === 30 && Number(day.label) % 3 !== 0 ? "" : day.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Weekly totals" description="Last 4 weeks of saved focus time.">
          <div className="grid grid-cols-4 items-end gap-3 pt-3">
            {analytics.weeks.map((week) => (
              <div key={week.key} className="flex flex-col items-center gap-2">
                <span className="text-[10px] tabular-nums" style={{ color: "var(--muted)" }}>
                  {week.seconds ? formatDurationCompact(week.seconds) : "0m"}
                </span>
                <div
                  className="flex h-36 w-full items-end rounded-t-lg"
                  style={{ background: "var(--background-soft)" }}
                >
                  <div
                    className="w-full rounded-t-lg"
                    style={{
                      height: week.seconds
                        ? `${Math.max(6, (week.seconds / analytics.weeklyPeak) * 100)}%`
                        : "2px",
                      background: "var(--accent)",
                      opacity: week.seconds ? 1 : 0.2,
                    }}
                  />
                </div>
                <span className="text-[10px]" style={{ color: "var(--muted)" }}>
                  {week.label}
                </span>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.3fr_.7fr]">
        <SectionCard title="Session history" description="Search and manage your saved focus blocks.">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by space or mode..."
            className="mb-4 h-9 w-full max-w-xs rounded-lg border px-3 text-xs"
            style={{
              background: "var(--surface-solid)",
              color: "var(--text)",
              borderColor: "var(--border)",
            }}
          />
          {analytics.filteredSessions.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              No matching sessions found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-[10px] uppercase tracking-wider" style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
                    <th className="py-2 pr-3 font-medium">Environment</th>
                    <th className="py-2 pr-3 font-medium">Mode</th>
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Duration</th>
                    <th className="py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border)" }}>
                  {analytics.filteredSessions.slice(0, 25).map((session) => {
                    const ts = timestampMillis(session.endedAt) || timestampMillis(session.createdAt);
                    return (
                      <tr key={session.id}>
                        <td className="py-2.5 pr-3 font-medium">{session.worldName || "Focus session"}</td>
                        <td className="py-2.5 pr-3 capitalize" style={{ color: "var(--muted)" }}>
                          {session.mode || "solo"}
                        </td>
                        <td className="py-2.5 pr-3" style={{ color: "var(--muted)" }}>
                          {ts ? formatDate(ts) : "—"}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums font-semibold">
                          {formatDurationCompact(Number(session.durationSeconds) || 0)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(session)}
                            aria-label="Delete session"
                            className="rounded p-1.5 hover:bg-[var(--surface-hover)]"
                            style={{ color: "var(--muted)" }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Achievements" description="Unlocked strictly from your actual records.">
          <div className="space-y-3">
            {achievements.map((a) => (
              <div key={a.title} className="flex items-start gap-3">
                <span
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    color: a.unlocked ? "var(--primary)" : "var(--muted)",
                    background: "var(--background-soft)",
                  }}
                >
                  <Award size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold">{a.title}</p>
                  <p className="text-[10px]" style={{ color: "var(--muted)" }}>
                    {a.detail}
                  </p>
                </div>
                <span
                  className="text-[10px] font-semibold"
                  style={{ color: a.unlocked ? "var(--success)" : "var(--muted)" }}
                >
                  {a.unlocked ? "Unlocked" : "Locked"}
                </span>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete focus session?"
        description="This permanently removes the selected session from your history and analytics."
        confirmLabel="Delete session"
        danger
        busy={deleting}
        onConfirm={() => void confirmDeleteSession()}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
