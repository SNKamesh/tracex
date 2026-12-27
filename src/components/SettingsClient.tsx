"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import {
  Bell,
  Camera,
  CreditCard,
  Database,
  Download,
  EyeOff,
  Info,
  LogOut,
  Mic,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Trash2,
  User,
} from "lucide-react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  arrayRemove,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import AppShell from "@/components/AppShell";
import PageHeader from "@/components/PageHeader";
import Button from "@/components/Button";
import Input from "@/components/Input";
import Toggle from "@/components/Toggle";
import Select from "@/components/Select";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { useTheme, Theme } from "@/context/ThemeProvider";
import { auth, db } from "@/lib/firebase";
import { api } from "@/lib/api";
import {
  containsAbusiveContent,
  getDisplayTraceXId,
  isAdultEligible,
  normalizeTier,
  SAFETY_DISCLAIMER_TEXT,
  SUBSCRIPTION_TIERS,
  SubscriptionTier,
  USER_TYPES,
  UserType,
} from "@/lib/tracex";

function Row({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="flex flex-col gap-3 border-b px-5 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
      style={{ borderColor: "var(--border)" }}
    >
      <div className="min-w-0">
        <p className="text-[13px] font-semibold">{title}</p>
        <p className="mt-0.5 max-w-lg text-[11px] leading-relaxed" style={{ color: "var(--muted)" }}>
          {description}
        </p>
      </div>
      <div className="sm:min-w-[200px] sm:max-w-[260px]">{children}</div>
    </div>
  );
}

function Card({
  id,
  icon: Icon,
  title,
  children,
}: {
  id?: string;
  icon: typeof User;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="tx-card scroll-mt-20 overflow-hidden">
      <div className="flex items-center gap-2 border-b px-5 py-3.5 text-[13px] font-semibold" style={{ borderColor: "var(--border)" }}>
        <Icon size={15} style={{ color: "var(--primary)" }} /> {title}
      </div>
      {children}
    </section>
  );
}

export default function SettingsClient() {
  const router = useRouter();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();

  const [uid, setUid] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [studyType, setStudyType] = useState<UserType>("Other");
  const [dob, setDob] = useState("");
  const [tracexId, setTracexId] = useState("");
  const [tier, setTier] = useState<SubscriptionTier>("freemium");
  const [hideOnline, setHideOnline] = useState(false);
  const [hideTraceXId, setHideTraceXId] = useState(false);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [micEligible, setMicEligible] = useState(false);
  const [safetyFilter, setSafetyFilter] = useState(true);
  const [soloDefaultMinutes, setSoloDefaultMinutes] = useState(25);
  const [notifStudy, setNotifStudy] = useState(true);
  const [notifBreak, setNotifBreak] = useState(true);
  const [notifTask, setNotifTask] = useState(true);
  const [notifDaily, setNotifDaily] = useState(false);
  const [notifWeekly, setNotifWeekly] = useState(false);
  const [browserNotif, setBrowserNotif] = useState(false);
  const [micStatus, setMicStatus] = useState<"unknown" | "granted" | "denied">("unknown");
  const [camStatus, setCamStatus] = useState<"unknown" | "granted" | "denied">("unknown");
  const [busy, setBusy] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setBrowserNotif(Notification.permission === "granted");
    }
    return onAuthStateChanged(auth, async (user) => {
      setUid(user?.uid ?? null);
      if (!user) return;
      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (!snap.exists()) return;
        const d = snap.data() as Record<string, unknown>;
        setName(String(d.name || ""));
        setStudyType(
          USER_TYPES.includes(d.studyType as UserType) ? (d.studyType as UserType) : "Other"
        );
        setDob(String(d.birthDate || ""));
        setTracexId(getDisplayTraceXId(d));
        setTier(normalizeTier(d.subscriptionTier));
        setHideOnline(Boolean(d.hideOnlineStatus));
        setHideTraceXId(Boolean(d.hideTraceXId));
        setMicEligible(Boolean(d.micEligible18Plus));
        setBlockedIds(
          Array.isArray(d.blockedUsers)
            ? d.blockedUsers.filter((id): id is string => typeof id === "string")
            : []
        );
        setSafetyFilter(d.safetyFilter !== false);
        setSoloDefaultMinutes(Number(d.soloDefaultMinutes) || 25);
        const prefs = (d.notificationPrefs || {}) as Record<string, boolean>;
        if (prefs.study !== undefined) setNotifStudy(Boolean(prefs.study));
        if (prefs.breaks !== undefined) setNotifBreak(Boolean(prefs.breaks));
        if (prefs.tasks !== undefined) setNotifTask(Boolean(prefs.tasks));
        if (prefs.daily !== undefined) setNotifDaily(Boolean(prefs.daily));
        if (prefs.weekly !== undefined) setNotifWeekly(Boolean(prefs.weekly));
      } catch (err) {
        console.error("Failed to load settings:", err);
      }
    });
  }, []);

  async function saveProfile() {
    if (!uid) return;
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      toast("Name must be at least 2 characters.", "error");
      return;
    }
    if (containsAbusiveContent(cleanName)) {
      toast(SAFETY_DISCLAIMER_TEXT, "error");
      return;
    }
    const eligible = isAdultEligible(dob);
    try {
      await setDoc(
        doc(db, "users", uid),
        {
          name: cleanName.slice(0, 60),
          studyType,
          birthDate: dob,
          micEligible18Plus: eligible,
        },
        { merge: true }
      );
      setMicEligible(eligible);
      toast(
        eligible
          ? "Profile saved. 18+ microphone eligibility verified."
          : "Profile saved. Microphone remains restricted until 18+.",
        "success"
      );
    } catch {
      toast("Could not save profile changes.", "error");
    }
  }

  async function savePrivacy(patch: Record<string, unknown>) {
    if (!uid) return;
    try {
      await setDoc(doc(db, "users", uid), patch, { merge: true });
      toast("Preference saved.", "success");
    } catch {
      toast("Could not save preference.", "error");
    }
  }

  async function saveNotifPrefs(next: Record<string, boolean>) {
    if (!uid) return;
    try {
      await setDoc(doc(db, "users", uid), { notificationPrefs: next }, { merge: true });
    } catch {
      toast("Could not save notification preferences.", "error");
    }
  }

  async function testPermission(kind: "mic" | "camera") {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast("Media device API unavailable in this browser.", "error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        kind === "mic" ? { audio: true } : { video: true }
      );
      stream.getTracks().forEach((t) => t.stop());
      if (kind === "mic") setMicStatus("granted");
      else setCamStatus("granted");
      toast(`${kind === "mic" ? "Microphone" : "Camera"} permission granted. Nothing was recorded.`, "success");
    } catch {
      if (kind === "mic") setMicStatus("denied");
      else setCamStatus("denied");
      toast(`${kind === "mic" ? "Microphone" : "Camera"} permission denied.`, "error");
    }
  }

  async function requestBrowserNotif() {
    if (!("Notification" in window)) {
      toast("Browser notifications are unsupported.", "error");
      return;
    }
    const perm = await Notification.requestPermission();
    setBrowserNotif(perm === "granted");
    toast(perm === "granted" ? "Browser notifications enabled." : "Notifications not granted.", "info");
  }

  async function exportData() {
    if (!uid || busy) return;
    setBusy(true);
    try {
      const [profileSnap, plansSnap] = await Promise.all([
        getDoc(doc(db, "users", uid)),
        getDocs(query(collection(db, "users", uid, "studyPlans"), orderBy("order"))),
      ]);
      let sessions: unknown[] = [];
      if (auth.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          const res = await api.get<{ sessions?: unknown[] }>("/api/sessions?limit=200", token);
          sessions = Array.isArray(res.sessions) ? res.sessions : [];
        } catch {
          // Continue exporting profile + plans.
        }
      }
      const payload = {
        product: "TraceX",
        version: 2,
        exportedAt: new Date().toISOString(),
        profile: profileSnap.exists() ? profileSnap.data() : null,
        studyPlans: plansSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        sessions,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `tracex-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
      toast("Backup JSON downloaded.", "success");
    } catch {
      toast("Export failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function restoreBackup(file: File | undefined) {
    if (!uid || !file) return;
    try {
      const parsed = JSON.parse(await file.text()) as {
        studyPlans?: Array<Record<string, unknown>>;
      };
      const plans = Array.isArray(parsed.studyPlans) ? parsed.studyPlans : [];
      if (!plans.length) {
        toast("Backup contains no study plans to restore.", "info");
        return;
      }
      const batch = writeBatch(db);
      const toImport = plans.slice(0, 50);
      toImport.forEach((plan, idx) => {
        const ref = doc(collection(db, "users", uid, "studyPlans"));
        batch.set(ref, {
          text: String(plan.text || "Restored task").slice(0, 200),
          priority: plan.priority === "high" || plan.priority === "low" ? plan.priority : "medium",
          dueDate: typeof plan.dueDate === "string" ? plan.dueDate : "",
          completed: Boolean(plan.completed),
          order: Date.now() + idx,
          createdAt: serverTimestamp(),
        });
      });
      await batch.commit();
      toast(
        plans.length > 50
          ? `Restored first 50 of ${plans.length} study plan tasks (batch safety limit).`
          : `Restored ${toImport.length} study plan task(s).`,
        "success"
      );
    } catch {
      toast("Invalid backup JSON file.", "error");
    }
  }

  async function unblockUser(targetUid: string) {
    if (!uid) return;
    try {
      await updateDoc(doc(db, "users", uid), {
        blockedUsers: arrayRemove(targetUid),
      });
      setBlockedIds((prev) => prev.filter((id) => id !== targetUid));
      toast("User unblocked.", "success");
    } catch {
      toast("Could not unblock user.", "error");
    }
  }

  function clearLocalCache() {
    try {
      const savedTheme = localStorage.getItem("tracex:theme");
      localStorage.clear();
      if (savedTheme) localStorage.setItem("tracex:theme", savedTheme);
      toast("Local browser cache cleared (theme preserved).", "success");
    } catch {
      toast("Could not clear local cache.", "error");
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Settings"
        subtitle="Manage your account, appearance, privacy, permissions, subscription tiers, and data."
      />

      <div className="mx-auto max-w-[920px] space-y-5">
        <Card icon={User} title="Account">
          <Row title="Display name" description={`Your TraceX ID: ${tracexId || "pending"}`}>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </Row>
          <Row title="Learner category" description="Used to tailor workspace defaults.">
            <Select value={studyType} onChange={(e) => setStudyType(e.target.value as UserType)}>
              {USER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Row>
          <Row title="Date of birth (18+ mic eligibility)" description={`Current microphone eligibility: ${micEligible ? "Eligible (18+)" : "Restricted (<18 or unverified)"}.`}>
            <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </Row>
          <Row title="Save account changes" description="Applies profile and age-eligibility updates to Firestore.">
            <Button onClick={() => void saveProfile()} disabled={!uid}>Save account</Button>
          </Row>
        </Card>

        <Card icon={Palette} title="Theme">
          <Row title="Color mode" description="Saved in tracex:theme and applied across every non-Classroom page.">
            <Select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
              <option value="amoled">AMOLED Black</option>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </Select>
          </Row>
        </Card>

        <Card icon={RefreshCw} title="Study Plan Sync">
          <Row title="Real-time Firestore sync" description="Study plans synchronize continuously across signed-in devices.">
            <span className="text-xs font-semibold" style={{ color: "var(--success)" }}>Active</span>
          </Row>
          <Row title="Backup & Export" description="Download a manual JSON snapshot of your profile, plans, and sessions.">
            <Button variant="secondary" onClick={() => void exportData()} disabled={busy || !uid}>
              <Download size={14} /> Export backup
            </Button>
          </Row>
        </Card>

        <Card id="subscription" icon={CreditCard} title="Subscription & Tiers">
          <div className="p-5">
            <p className="mb-4 text-xs" style={{ color: "var(--muted)" }}>
              Current entitlement (server-authoritative):{" "}
              <strong style={{ color: "var(--primary)" }}>{SUBSCRIPTION_TIERS[tier].name}</strong>.
              Payment checkout is disabled until a billing provider is configured.
            </p>
            <div className="grid gap-3 md:grid-cols-3">
              {(["freemium", "pro", "supreme"] as SubscriptionTier[]).map((id) => {
                const spec = SUBSCRIPTION_TIERS[id];
                const isCurrent = tier === id;
                return (
                  <div
                    key={id}
                    className="rounded-xl border p-4"
                    style={{
                      borderColor: isCurrent ? "var(--primary)" : "var(--border)",
                      background: "var(--background-soft)",
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{spec.name}</span>
                      {isCurrent && (
                        <span className="text-[10px] font-semibold" style={{ color: "var(--primary)" }}>
                          Active
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>{spec.priceLabel}</p>
                    <ul className="mt-3 space-y-1 text-[11px]" style={{ color: "var(--text-soft)" }}>
                      {spec.highlights.map((h) => (
                        <li key={h}>• {h}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>

        <Card icon={Sliders} title="Blocker & Session Defaults">
          <Row title="Website blocker & Beast Mode" description="Manage blocked domains, timers, and Chrome extension sync.">
            <Button variant="secondary" onClick={() => void router.push("/blocker")}>Open Blocker</Button>
          </Row>
          <Row title="Default solo block (minutes)" description="Used when launching solo study sessions.">
            <Input
              type="number"
              min={5}
              max={180}
              value={soloDefaultMinutes}
              onChange={(e) => {
                const v = Math.min(180, Math.max(5, Number(e.target.value) || 25));
                setSoloDefaultMinutes(v);
                void savePrivacy({ soloDefaultMinutes: v });
              }}
            />
          </Row>
          <Row title="Session safety filter" description="Keeps room moderation filtering enabled by default.">
            <Toggle
              checked={safetyFilter}
              onChange={(next) => {
                setSafetyFilter(next);
                void savePrivacy({ safetyFilter: next });
              }}
              label={safetyFilter ? "Enabled" : "Off"}
            />
          </Row>
        </Card>

        <Card icon={ShieldCheck} title="Privacy">
          <Row title="Hide online status" description="Friends see you as offline.">
            <Toggle
              checked={hideOnline}
              onChange={(next) => {
                setHideOnline(next);
                void savePrivacy({ hideOnlineStatus: next, status: next ? "Offline" : "Online" });
              }}
              label={hideOnline ? "Hidden" : "Visible"}
            />
          </Row>
          <Row title="Hide TraceX ID from discovery" description="Prevents others from finding your account by TraceX ID.">
            <Toggle
              checked={hideTraceXId}
              onChange={(next) => {
                setHideTraceXId(next);
                void savePrivacy({ hideTraceXId: next });
              }}
              label={hideTraceXId ? "Hidden" : "Discoverable"}
            />
          </Row>
          <Row title="Blocked users" description="Users blocked from contacting you or sending friend requests.">
            {blockedIds.length === 0 ? (
              <span className="text-xs font-medium" style={{ color: "var(--muted)" }}>
                <EyeOff size={13} className="mr-1 inline" /> 0 blocked
              </span>
            ) : (
              <div className="space-y-1.5">
                {blockedIds.map((blockedUid) => (
                  <div key={blockedUid} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-mono" style={{ color: "var(--muted)" }}>
                      {blockedUid.slice(0, 12)}…
                    </span>
                    <button
                      type="button"
                      onClick={() => void unblockUser(blockedUid)}
                      className="font-semibold hover:underline"
                      style={{ color: "var(--primary)" }}
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Row>
        </Card>

        <Card icon={Camera} title="Device Permissions">
          <Row title="Microphone" description="Permission test only. Audio is never recorded or uploaded.">
            <Button variant="secondary" onClick={() => void testPermission("mic")}>
              <Mic size={14} /> {micStatus === "granted" ? "Granted" : micStatus === "denied" ? "Denied" : "Check mic"}
            </Button>
          </Row>
          <Row title="Camera" description="Permission test only. Video never leaves your device.">
            <Button variant="secondary" onClick={() => void testPermission("camera")}>
              <Camera size={14} /> {camStatus === "granted" ? "Granted" : camStatus === "denied" ? "Denied" : "Check camera"}
            </Button>
          </Row>
          <Row title="Browser notifications" description="Required for scheduled study plan reminders.">
            <Button variant="secondary" onClick={() => void requestBrowserNotif()}>
              <Bell size={14} /> {browserNotif ? "Allowed" : "Enable"}
            </Button>
          </Row>
        </Card>

        <Card icon={Bell} title="Notifications">
          {[
            { key: "study", label: "Study reminders", value: notifStudy, set: setNotifStudy },
            { key: "breaks", label: "Break reminders", value: notifBreak, set: setNotifBreak },
            { key: "tasks", label: "Task reminders", value: notifTask, set: setNotifTask },
            { key: "daily", label: "Daily summary", value: notifDaily, set: setNotifDaily },
            { key: "weekly", label: "Weekly summary", value: notifWeekly, set: setNotifWeekly },
          ].map(({ key, label, value, set }) => (
            <Row key={key} title={label} description="Saved to your TraceX account preferences.">
              <Toggle
                checked={value}
                onChange={(next) => {
                  set(next);
                  void saveNotifPrefs({
                    study: key === "study" ? next : notifStudy,
                    breaks: key === "breaks" ? next : notifBreak,
                    tasks: key === "tasks" ? next : notifTask,
                    daily: key === "daily" ? next : notifDaily,
                    weekly: key === "weekly" ? next : notifWeekly,
                  });
                }}
                label={value ? "On" : "Off"}
              />
            </Row>
          ))}
        </Card>

        <Card icon={Database} title="Data & Recovery">
          <Row title="Restore study plans from backup" description="Imports tasks from a previously exported TraceX JSON backup.">
            <label className="inline-flex cursor-pointer items-center justify-center rounded-xl border px-4 py-2 text-xs font-semibold hover:bg-[var(--surface-hover)]" style={{ borderColor: "var(--border)" }}>
              Choose JSON file
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  void restoreBackup(e.target.files?.[0]);
                  e.currentTarget.value = "";
                }}
              />
            </label>
          </Row>
          <Row title="Clear local browser cache" description="Clears cached localStorage keys while preserving your theme.">
            <Button variant="secondary" onClick={clearLocalCache}>
              <Trash2 size={14} /> Clear cache
            </Button>
          </Row>
        </Card>

        <Card icon={Info} title="About">
          <Row title="TraceX version" description="Student productivity platform · Classroom module preserved unmodified.">
            <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>v1.1.0</span>
          </Row>
          <Row title="Safety policy" description="Community standard required for all accounts.">
            <span className="text-[11px]" style={{ color: "var(--muted)" }}>{SAFETY_DISCLAIMER_TEXT}</span>
          </Row>
        </Card>

        <div className="flex justify-end pb-6">
          <Button variant="secondary" onClick={() => setSignOutOpen(true)}>
            <LogOut size={15} /> Sign out
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={signOutOpen}
        title="Sign out of TraceX?"
        description="You can sign back in anytime with your email or phone credentials."
        confirmLabel="Sign out"
        onConfirm={async () => {
          await signOut(auth);
          setSignOutOpen(false);
          void router.replace("/");
        }}
        onCancel={() => setSignOutOpen(false)}
      />
    </AppShell>
  );
}
