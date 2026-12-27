"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import {
  ArrowRight,
  Bot,
  Clock3,
  Copy,
  Flame,
  Focus,
  Plus,
  Target,
  Users,
} from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import AppShell from "./AppShell";
import AdsBanner from "./AdsBanner";
import PageHeader from "./PageHeader";
import SectionCard from "./SectionCard";
import StatCard from "./StatCard";
import StudyPlanList from "./StudyPlanList";
import { auth, db } from "@/lib/firebase";
import { api } from "@/lib/api";
import {
  formatDurationCompact,
  generateTraceXId,
  getDisplayTraceXId,
  localDateKey,
  normalizeTier,
  SUBSCRIPTION_TIERS,
  SubscriptionTier,
  timestampMillis,
} from "@/lib/tracex";

type ProfileState = {
  name: string;
  studyType: string;
  tracexId: string;
  tier: SubscriptionTier;
};

type RecentPage = { path: string; title: string; visitedAt: number };
type SessionRecord = {
  id: string;
  durationSeconds?: number;
  distractions?: number;
  endedAt?: unknown;
  createdAt?: unknown;
  worldName?: string | null;
};

function greetingByHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function HomeClient() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileState>({
    name: "",
    studyType: "",
    tracexId: "",
    tier: "freemium",
  });
  const [loaded, setLoaded] = useState(false);
  const [idCopied, setIdCopied] = useState(false);
  const [recentPages, setRecentPages] = useState<RecentPage[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [sessionsError, setSessionsError] = useState("");
  const [sessionsLoading, setSessionsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        if (!cancelled) {
          setLoaded(true);
          setSessionsLoading(false);
        }
        return;
      }

      try {
        const userRef = doc(db, "users", user.uid);
        const snap = await getDoc(userRef);
        const data = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
        let tracexId = getDisplayTraceXId(data);

        if (!tracexId) {
          let candidate = "";
          for (let i = 0; i < 6; i += 1) {
            candidate = generateTraceXId();
            const existing = await getDocs(
              query(collection(db, "users"), where("tracexId", "==", candidate))
            );
            if (existing.empty) break;
          }
          tracexId = candidate;
          if (snap.exists()) {
            await updateDoc(userRef, { tracexId });
          } else {
            await setDoc(userRef, {
              uid: user.uid,
              name: user.displayName || "",
              studyType: "",
              email: user.email || "",
              tracexId,
              subscriptionTier: "freemium",
              createdAt: Date.now(),
            });
          }
        }

        if (!cancelled) {
          setProfile({
            name: typeof data.name === "string" ? data.name : user.displayName || "",
            studyType: typeof data.studyType === "string" ? data.studyType : "",
            tracexId,
            tier: normalizeTier(data.subscriptionTier),
          });
          setLoaded(true);
        }
      } catch (error) {
        console.error("Unable to load TraceX profile", error);
        if (!cancelled) setLoaded(true);
      }

      try {
        const token = await user.getIdToken();
        const response = await api.get<{ sessions?: SessionRecord[] }>("/api/sessions?limit=200", token);
        if (!cancelled) {
          setSessions(Array.isArray(response.sessions) ? response.sessions : []);
          setSessionsError("");
        }
      } catch (error) {
        console.error("Unable to load sessions on Home", error);
        if (!cancelled) setSessionsError("Session metrics unavailable right now.");
      } finally {
        if (!cancelled) setSessionsLoading(false);
      }
    });

    try {
      const stored = JSON.parse(localStorage.getItem("tracex:recently-opened") || "[]");
      if (Array.isArray(stored)) {
        setRecentPages(
          stored
            .filter((item) => item && typeof item.path === "string" && typeof item.title === "string")
            .slice(0, 5)
        );
      }
    } catch {
      localStorage.removeItem("tracex:recently-opened");
    }

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const stats = useMemo(() => {
    const now = new Date();
    const todayKey = localDateKey(now);
    const activeDays = new Set<string>();
    let todaySeconds = 0;
    let totalSeconds = 0;
    let todayDistractions = 0;

    sessions.forEach((session) => {
      const duration = Math.max(0, Number(session.durationSeconds) || 0);
      const interruptions = Math.max(0, Number(session.distractions) || 0);
      const ts = timestampMillis(session.endedAt) || timestampMillis(session.createdAt);
      totalSeconds += duration;
      if (ts > 0) {
        const key = localDateKey(new Date(ts));
        activeDays.add(key);
        if (key === todayKey) {
          todaySeconds += duration;
          todayDistractions += interruptions;
        }
      }
    });

    // Distraction time is estimated strictly as 60s per recorded tab-away event, never exceeding session time.
    const estimatedDistractionSeconds = Math.min(todaySeconds, todayDistractions * 60);
    const focusSeconds = Math.max(0, todaySeconds - estimatedDistractionSeconds);

    let streak = 0;
    const cursor = new Date(now);
    if (!activeDays.has(todayKey)) cursor.setDate(cursor.getDate() - 1);
    while (streak < 365 && activeDays.has(localDateKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    return {
      todaySeconds,
      focusSeconds,
      distractionSeconds: estimatedDistractionSeconds,
      totalSeconds,
      todayDistractions,
      streak,
    };
  }, [sessions]);

  const [greeting, setGreeting] = useState("Welcome back");
  useEffect(() => {
    setGreeting(greetingByHour(new Date().getHours()));
  }, []);
  const tierSpec = SUBSCRIPTION_TIERS[profile.tier];

  async function handleCopyId() {
    if (!profile.tracexId) return;
    try {
      await navigator.clipboard.writeText(profile.tracexId);
      setIdCopied(true);
      window.setTimeout(() => setIdCopied(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  }

  const quickActions = [
    { label: "Solo Session", hint: "Enter focus space", href: "/sessions?tab=solo", icon: Focus },
    { label: "Create Session", hint: "Start a study room", href: "/sessions?tab=create", icon: Plus },
    { label: "Join Session", hint: "Use a room code", href: "/sessions?tab=join", icon: Users },
    { label: "NoteX Bot", hint: "Summarize & quiz", href: "/notex", icon: Bot },
  ];

  return (
    <AppShell>
      <PageHeader
        title={loaded ? `${greeting}, ${profile.name || "Scholar"}` : greeting}
        subtitle={
          profile.studyType
            ? `${profile.studyType} · Your TraceX workspace`
            : "Your workspace for focused study and real progress."
        }
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full border px-3 py-1 text-[11px] font-semibold"
              style={{
                borderColor: "var(--border)",
                background: "var(--surface)",
                color: profile.tier === "freemium" ? "var(--muted)" : "var(--primary)",
              }}
            >
              {tierSpec.name}
            </span>
            {profile.tracexId && (
              <button
                type="button"
                onClick={() => void handleCopyId()}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] hover:bg-[var(--surface-hover)]"
                style={{ borderColor: "var(--border)", background: "var(--surface)" }}
              >
                {profile.tracexId} <Copy size={11} />
                {idCopied && <span style={{ color: "var(--success)" }}>Copied</span>}
              </button>
            )}
          </div>
        }
      />

      <AdsBanner visible={tierSpec.adsEnabled} />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-5">
        <StatCard
          label="Today's study"
          value={sessionsLoading ? "—" : formatDurationCompact(stats.todaySeconds)}
          icon={<Clock3 size={16} />}
          hint="Recorded today"
        />
        <StatCard
          label="Focus hours"
          value={sessionsLoading ? "—" : formatDurationCompact(stats.focusSeconds)}
          icon={<Focus size={16} />}
          hint="Net of tab-away time"
        />
        <StatCard
          label="Distractions"
          value={sessionsLoading ? "—" : String(stats.todayDistractions)}
          icon={<Target size={16} />}
          hint={`${formatDurationCompact(stats.distractionSeconds)} est. impact`}
        />
        <StatCard
          label="Total recorded"
          value={sessionsLoading ? "—" : formatDurationCompact(stats.totalSeconds)}
          icon={<Clock3 size={16} />}
          hint={`Across ${sessions.length} sessions`}
        />
        <StatCard
          label="Current streak"
          value={sessionsLoading ? "—" : `${stats.streak}d`}
          icon={<Flame size={16} />}
          hint="Consecutive days"
        />
      </div>

      {sessionsError && (
        <p
          role="alert"
          className="mb-4 rounded-xl border px-4 py-2.5 text-xs"
          style={{ borderColor: "var(--border)", color: "var(--warning)", background: "var(--surface)" }}
        >
          {sessionsError}
        </p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {quickActions.map(({ label, hint, href, icon: Icon }) => (
          <button
            key={label}
            type="button"
            onClick={() => void router.push(href)}
            className="tx-card flex items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-[var(--surface-hover)]"
          >
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <Icon size={15} style={{ color: "var(--primary)" }} />
                {label}
              </span>
              <span className="mt-1 block text-[11px]" style={{ color: "var(--muted)" }}>
                {hint}
              </span>
            </span>
            <ArrowRight size={14} className="shrink-0" style={{ color: "var(--muted)" }} />
          </button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(280px,.85fr)]">
        <SectionCard
          title="Today's Study Plan"
          description="Synced in real time across your devices."
        >
          <StudyPlanList compact />
        </SectionCard>

        <div className="space-y-4">
          <SectionCard title="Recently opened" description="Pick up where you left off.">
            {recentPages.length ? (
              <div className="space-y-2">
                {recentPages.map((page) => (
                  <button
                    key={page.path}
                    type="button"
                    onClick={() => void router.push(page.path)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors hover:bg-[var(--surface-hover)]"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <span className="font-medium">{page.title}</span>
                    <ArrowRight size={13} style={{ color: "var(--muted)" }} />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Visited pages will appear here automatically.
              </p>
            )}
          </SectionCard>

          <SectionCard title="Recent sessions" description="Latest saved focus blocks.">
            {sessionsLoading ? (
              <p className="text-xs" style={{ color: "var(--muted)" }}>Loading...</p>
            ) : sessions.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                No saved sessions yet. Start a Solo Session to record your progress.
              </p>
            ) : (
              <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                {sessions.slice(0, 4).map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                    <span className="truncate font-medium">
                      {s.worldName || "Focus session"}
                    </span>
                    <span className="tabular-nums" style={{ color: "var(--muted)" }}>
                      {formatDurationCompact(Number(s.durationSeconds) || 0)}
                    </span>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => void router.push("/dashboard")}
                  className="pt-3 text-[11px] font-semibold hover:underline"
                  style={{ color: "var(--primary)" }}
                >
                  Open full dashboard
                </button>
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </AppShell>
  );
}
