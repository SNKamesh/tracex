"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, Globe2, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { doc, getDoc, onSnapshot, setDoc } from "firebase/firestore";
import AppShell from "./AppShell";
import PageHeader from "./PageHeader";
import Button from "./Button";
import Input from "./Input";
import SectionCard from "./SectionCard";
import Toggle from "./Toggle";
import { auth, db } from "@/lib/firebase";
import { normalizeDomain } from "@/lib/security";
import { formatClockTimer, normalizeTier, SubscriptionTier } from "@/lib/tracex";

type ExtensionState = {
  blockedSites?: string[];
  beastMode?: boolean;
  timerUntil?: number;
  attemptsBlocked?: number;
  incognitoAllowed?: boolean;
};

type ExtensionMessage = { source?: string; type?: string; state?: ExtensionState };

const TIMER_PRESETS = [15, 30, 45, 60, 90] as const;

export default function BlockerClient() {
  const [uid, setUid] = useState<string | null>(null);
  const [tier, setTier] = useState<SubscriptionTier>("freemium");
  const [cloudReady, setCloudReady] = useState(false);
  const [sites, setSites] = useState<string[]>([]);
  const [beastMode, setBeastMode] = useState(false);
  const [timerUntil, setTimerUntil] = useState(0);
  const [tabSwitchDetection, setTabSwitchDetection] = useState(true);
  const [incognitoDetection, setIncognitoDetection] = useState(false);
  const [incognitoAllowed, setIncognitoAllowed] = useState<boolean | null>(null);
  const [attemptsBlocked, setAttemptsBlocked] = useState(0);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [extensionConnected, setExtensionConnected] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const blockerDocRef = useRef<ReturnType<typeof doc> | null>(null);
  const latestPayloadRef = useRef<ExtensionState>({});

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    latestPayloadRef.current = {
      blockedSites: sites,
      beastMode,
      timerUntil,
    };
  }, [sites, beastMode, timerUntil]);

  useEffect(() => {
    let unsubCloud: (() => void) | undefined;
    const unsubAuth = auth.onAuthStateChanged(async (user) => {
      unsubCloud?.();
      setUid(user?.uid ?? null);
      if (!user) {
        setCloudReady(true);
        setError("Sign in to sync your blocker settings.");
        return;
      }

      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        setTier(normalizeTier(userSnap.data()?.subscriptionTier));
      } catch {
        // Non-fatal.
      }

      const ref = doc(db, "users", user.uid, "settings", "blocker");
      blockerDocRef.current = ref;
      unsubCloud = onSnapshot(
        ref,
        (snapshot) => {
          const data = snapshot.exists() ? snapshot.data() : {};
          const nextSites = Array.isArray(data.blockedSites)
            ? data.blockedSites.filter((v: unknown): v is string => typeof v === "string")
            : [];
          setSites(nextSites);
          setBeastMode(Boolean(data.beastMode));
          setTimerUntil(typeof data.timerUntil === "number" ? data.timerUntil : 0);
          setTabSwitchDetection(data.tabSwitchDetection !== false);
          setIncognitoDetection(Boolean(data.incognitoDetection));
          setAttemptsBlocked((prev) => Math.max(prev, Number(data.attemptsBlocked) || 0));
          setCloudReady(true);
          setError("");
          window.postMessage(
            {
              source: "tracex-web",
              type: "SET_BLOCKER_STATE",
              state: {
                blockedSites: nextSites,
                beastMode: Boolean(data.beastMode),
                timerUntil: typeof data.timerUntil === "number" ? data.timerUntil : 0,
              },
            },
            window.location.origin
          );
        },
        () => {
          setError("Could not sync blocker settings. Check Firestore rules.");
          setCloudReady(true);
        }
      );
    });
    return () => {
      unsubAuth();
      unsubCloud?.();
    };
  }, []);

  useEffect(() => {
    function handleMsg(event: MessageEvent<ExtensionMessage>) {
      if (
        event.source !== window ||
        event.origin !== window.location.origin ||
        event.data?.source !== "tracex-extension"
      ) {
        return;
      }
      if (event.data.type === "READY") {
        setExtensionConnected(true);
        window.postMessage({ source: "tracex-web", type: "GET_BLOCKER_STATE" }, window.location.origin);
        return;
      }
      if (event.data.type === "BLOCKER_STATE" && event.data.state) {
        setExtensionConnected(true);
        if (typeof event.data.state.attemptsBlocked === "number") {
          setAttemptsBlocked(event.data.state.attemptsBlocked);
        }
        if (typeof event.data.state.incognitoAllowed === "boolean") {
          setIncognitoAllowed(event.data.state.incognitoAllowed);
        }
        window.postMessage(
          { source: "tracex-web", type: "SET_BLOCKER_STATE", state: latestPayloadRef.current },
          window.location.origin
        );
      }
      if (event.data.type === "SYNC_SAVED") {
        setNotice("Synced with the TraceX Chrome extension.");
      }
    }

    window.addEventListener("message", handleMsg);
    window.postMessage({ source: "tracex-web", type: "GET_BLOCKER_STATE" }, window.location.origin);
    return () => window.removeEventListener("message", handleMsg);
  }, []);

  async function savePatch(patch: Record<string, unknown>, successMsg: string) {
    if (!uid || !blockerDocRef.current) return;
    try {
      await setDoc(blockerDocRef.current, { ...patch, updatedAt: Date.now() }, { merge: true });
      setNotice(successMsg);
      setError("");
    } catch {
      setError("Could not save blocker settings.");
    }
  }

  async function addSite(event: React.FormEvent) {
    event.preventDefault();
    const domain = normalizeDomain(input);
    if (!domain) {
      setError("Enter a valid domain, such as youtube.com.");
      return;
    }
    if (sites.includes(domain)) {
      setError("That domain is already blocked.");
      return;
    }
    const next = [...sites, domain];
    setSites(next);
    setInput("");
    await savePatch({ blockedSites: next }, `Added ${domain} to block list.`);
  }

  async function removeSite(site: string) {
    if (timerUntil > Date.now() && beastMode) {
      setError("Cannot remove blocked sites while a Beast Mode timer is active.");
      return;
    }
    const next = sites.filter((s) => s !== site);
    setSites(next);
    await savePatch({ blockedSites: next }, `Removed ${site}.`);
  }

  async function startTimerBlock(minutes: number) {
    const until = Date.now() + minutes * 60 * 1000;
    setTimerUntil(until);
    await savePatch({ timerUntil: until }, `Timer-based blocking active for ${minutes} minutes.`);
  }

  const remainingSeconds = useMemo(
    () => Math.max(0, Math.floor((timerUntil - nowMs) / 1000)),
    [timerUntil, nowMs]
  );

  const beastAllowed = tier === "pro" || tier === "supreme";

  return (
    <AppShell>
      <PageHeader
        title="Website Blocker"
        subtitle="Manage distracting domains, timer-based blocks, and Chrome extension sync."
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <SectionCard title="Blocked domains" description="Synced with Firestore and the TraceX Chrome extension.">
            <form className="flex flex-col gap-2 sm:flex-row" onSubmit={addSite}>
              <Input
                value={input}
                onChange={(e) => { setInput(e.target.value); setError(""); }}
                placeholder="youtube.com"
                aria-label="Website domain"
              />
              <Button type="submit" disabled={!uid || !cloudReady} className="shrink-0">
                <Plus size={15} /> Add domain
              </Button>
            </form>
            {error && <p role="alert" className="mt-2 text-xs" style={{ color: "var(--danger)" }}>{error}</p>}
            {notice && <p aria-live="polite" className="mt-2 text-xs" style={{ color: "var(--success)" }}>{notice}</p>}

            <div className="mt-4 divide-y rounded-xl border" style={{ borderColor: "var(--border)" }}>
              {sites.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <Globe2 size={22} className="mx-auto" style={{ color: "var(--muted)" }} />
                  <p className="mt-2 text-xs font-semibold">No blocked domains yet</p>
                </div>
              ) : (
                sites.map((site) => (
                  <div key={site} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <span className="flex items-center gap-2 break-all">
                      <Globe2 size={14} style={{ color: "var(--muted)" }} /> {site}
                    </span>
                    <button
                      type="button"
                      onClick={() => void removeSite(site)}
                      aria-label={`Remove ${site}`}
                      className="rounded-lg p-1.5 hover:bg-[var(--surface-hover)]"
                      style={{ color: "var(--muted)" }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </SectionCard>

          <SectionCard title="Focus lock controls" description="Configure timer-based blocking and detection options.">
            <div className="mb-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
                <Clock size={14} style={{ color: "var(--primary)" }} /> Timer-based block
              </p>
              <div className="flex flex-wrap gap-2">
                {TIMER_PRESETS.map((m) => (
                  <Button key={m} variant="secondary" onClick={() => void startTimerBlock(m)}>
                    {m} min
                  </Button>
                ))}
                {remainingSeconds > 0 && !beastMode && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setTimerUntil(0);
                      void savePatch({ timerUntil: 0 }, "Timer cancelled.");
                    }}
                  >
                    Stop ({formatClockTimer(remainingSeconds)})
                  </Button>
                )}
              </div>
              {remainingSeconds > 0 && (
                <p className="mt-2 font-mono text-xs" style={{ color: "var(--primary)" }}>
                  Block timer remaining: {formatClockTimer(remainingSeconds)}
                </p>
              )}
            </div>

            <div className="space-y-4 border-t pt-4" style={{ borderColor: "var(--border)" }}>
              <Toggle
                checked={beastMode}
                onChange={async (next) => {
                  if (next && !beastAllowed) {
                    setError("Beast Mode requires Pro or Supreme entitlement.");
                    return;
                  }
                  if (!next && remainingSeconds > 0) {
                    setError("Beast Mode cannot be turned off while a block timer is running.");
                    return;
                  }
                  if (!auth.currentUser) return;
                  try {
                    const token = await auth.currentUser.getIdToken();
                    const res = await fetch("/api/blocker", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                      },
                      body: JSON.stringify({ beastMode: next }),
                    });
                    if (!res.ok) {
                      const err = (await res.json().catch(() => ({}))) as { error?: string };
                      setError(err.error || "Could not update Beast Mode lock.");
                      return;
                    }
                    setBeastMode(next);
                    setError("");
                    setNotice(next ? "Beast Mode lock enabled." : "Beast Mode disabled.");
                  } catch {
                    setError("Could not reach blocker API to verify Beast Mode entitlement.");
                  }
                }}
                label="Beast Mode lock"
                description="Locks changes while a timer is active. Server-verified Pro / Supreme entitlement required."
              />
              <Toggle
                checked={tabSwitchDetection}
                onChange={(next) => {
                  setTabSwitchDetection(next);
                  void savePatch({ tabSwitchDetection: next }, "Tab-switch detection updated.");
                }}
                label="Tab-switch detection"
                description="Track tab exits during active focus sessions."
              />
              <Toggle
                checked={incognitoDetection}
                onChange={(next) => {
                  setIncognitoDetection(next);
                  void savePatch({ incognitoDetection: next }, "Incognito detection preference saved.");
                }}
                label="Incognito permission check"
                description="Checks if Chrome allows this extension in Incognito windows."
              />
            </div>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <div className="tx-card p-5">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <ShieldCheck size={16} style={{ color: "var(--primary)" }} /> Extension status
            </div>
            <p className="mt-3 text-3xl font-semibold tabular-nums">{sites.length}</p>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>blocked domains saved</p>
            <div className="mt-4 space-y-1.5 text-[11px]" style={{ color: "var(--muted)" }}>
              <p style={{ color: extensionConnected ? "var(--success)" : "var(--muted)" }}>
                {extensionConnected ? "Chrome extension connected" : "Chrome extension not detected"}
              </p>
              <p>Blocked attempts logged: <strong style={{ color: "var(--text)" }}>{attemptsBlocked}</strong></p>
              {incognitoAllowed !== null && (
                <p>Incognito access: {incognitoAllowed ? "Allowed" : "Not enabled in browser settings"}</p>
              )}
            </div>
          </div>

          <div
            className="rounded-xl border p-4 text-[11px] leading-relaxed"
            style={{ borderColor: "var(--border)", background: "var(--background-soft)", color: "var(--muted)" }}
          >
            <p className="font-semibold" style={{ color: "var(--text)" }}>Browser security scope</p>
            <p className="mt-1.5">
              Browser extensions cannot make themselves impossible to uninstall or override OS settings.
              Native Android/iOS blocking architecture is documented in <code>docs/MOBILE_ARCHITECTURE.md</code>.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
