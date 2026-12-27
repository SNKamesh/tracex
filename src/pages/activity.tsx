"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, Search } from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, orderBy, query, limit } from "firebase/firestore";
import AppShell from "@/components/AppShell";
import PageHeader from "@/components/PageHeader";
import SectionCard from "@/components/SectionCard";
import { auth, db } from "@/lib/firebase";
import type { ActivityEntry } from "@/lib/tracex";

const CATEGORIES = ["all", "study", "session", "friends", "notex", "settings", "security", "trash"] as const;

export default function ActivityPage() {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let unsubDb: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      unsubDb?.();
      if (!user) {
        setEntries([]);
        setLoading(false);
        return;
      }
      unsubDb = onSnapshot(
        query(
          collection(db, "users", user.uid, "activity"),
          orderBy("createdAt", "desc"),
          limit(100)
        ),
        (snap) => {
          setEntries(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ActivityEntry, "id">),
            }))
          );
          setError("");
          setLoading(false);
        },
        (err) => {
          console.error("Activity feed error:", err);
          setError("Could not load activity log. Check your Firestore access rules.");
          setLoading(false);
        }
      );
    });
    return () => {
      unsubAuth();
      unsubDb?.();
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (category !== "all" && entry.category !== category) return false;
      if (q && !`${entry.action} ${entry.detail}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [entries, category, search]);

  return (
    <AppShell>
      <PageHeader
        title="Activity"
        subtitle="Your private chronological log of TraceX actions and updates."
      />

      <SectionCard>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className="rounded-lg border px-2.5 py-1 text-[11px] font-medium capitalize"
                style={{
                  borderColor: category === cat ? "var(--primary)" : "var(--border)",
                  color: category === cat ? "var(--primary)" : "var(--muted)",
                  background: category === cat
                    ? "color-mix(in srgb, var(--primary), transparent 90%)"
                    : "transparent",
                }}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-2.5" style={{ color: "var(--muted)" }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search activity..."
              className="h-8 rounded-lg border pl-8 pr-3 text-xs"
              style={{
                background: "var(--surface-solid)",
                color: "var(--text)",
                borderColor: "var(--border)",
              }}
            />
          </div>
        </div>

        {error && <p role="alert" className="mb-3 text-xs" style={{ color: "var(--danger)" }}>{error}</p>}

        {loading ? (
          <p className="py-10 text-center text-xs" style={{ color: "var(--muted)" }}>Loading activity...</p>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center">
            <Activity size={24} className="mx-auto" style={{ color: "var(--muted)" }} />
            <p className="mt-3 text-sm font-semibold">No activity recorded yet</p>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              Adding study tasks, completing sessions, or changing settings will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--border)" }}>
            {filtered.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {entry.action}
                    <span
                      className="ml-2 rounded border px-1.5 py-0.5 text-[10px] font-medium capitalize"
                      style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                    >
                      {entry.category}
                    </span>
                  </p>
                  {entry.detail && (
                    <p className="mt-0.5 truncate" style={{ color: "var(--muted)" }}>
                      {entry.detail}
                    </p>
                  )}
                </div>
                <time className="shrink-0 text-[11px] tabular-nums" style={{ color: "var(--muted)" }}>
                  {entry.createdAt
                    ? new Intl.DateTimeFormat(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      }).format(new Date(entry.createdAt))
                    : ""}
                </time>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </AppShell>
  );
}
