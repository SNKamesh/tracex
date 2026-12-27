"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { ArrowRight, Focus, Lock, Plus, Users } from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import {
  APPROVED_WALLPAPERS,
  canAccessTier,
  normalizeTier,
  SUBSCRIPTION_TIERS,
  SubscriptionTier,
  WallpaperPreset,
} from "@/lib/tracex";
import Button from "@/components/Button";
import Input from "@/components/Input";
import { useToast } from "@/components/ToastProvider";
import FocusRoom from "./FocusRoom";
import GroupRoomView from "./GroupRoomView";

type Tab = "solo" | "create" | "join";

type PublicRoom = {
  code: string;
  name: string;
  wallpaper: string;
  hostName: string;
  participantCount: number;
  maxParticipants: number;
  locked: boolean;
  requiresPassword: boolean;
};

export default function FocusLobby() {
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("solo");
  const [uid, setUid] = useState<string | null>(null);
  const [userName, setUserName] = useState("Host");
  const [tier, setTier] = useState<SubscriptionTier>("freemium");
  const [micEligible, setMicEligible] = useState(false);

  // Solo state
  const [selectedWallpaper, setSelectedWallpaper] = useState<WallpaperPreset>(APPROVED_WALLPAPERS[0]);
  const [inSolo, setInSolo] = useState(false);

  // Create room state
  const [roomName, setRoomName] = useState("");
  const [maxParticipants, setMaxParticipants] = useState(20);
  const [roomPassword, setRoomPassword] = useState("");
  const [micEnabled, setMicEnabled] = useState(false);
  const [creating, setCreating] = useState(false);

  // Join room state
  const [joinCode, setJoinCode] = useState("");
  const [joinPassword, setJoinPassword] = useState("");
  const [publicRooms, setPublicRooms] = useState<PublicRoom[]>([]);
  const [activeGroupCode, setActiveGroupCode] = useState<string | null>(null);

  useEffect(() => {
    const qTab = router.query.tab;
    if (qTab === "solo" || qTab === "create" || qTab === "join") setTab(qTab);
    if (typeof router.query.code === "string") setJoinCode(router.query.code.toUpperCase());
  }, [router.query]);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) return;
      setUid(user.uid);
      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (snap.exists()) {
          const d = snap.data() as Record<string, unknown>;
          const nextTier = normalizeTier(d.subscriptionTier);
          setTier(nextTier);
          setUserName(String(d.name || user.displayName || "Host"));
          setMicEligible(Boolean(d.micEligible18Plus));
          setMaxParticipants(SUBSCRIPTION_TIERS[nextTier].maxParticipants);
        }
      } catch {
        // Ignore profile read failure.
      }
    });
  }, []);

  useEffect(() => {
    if (tab !== "join") return;
    getDocs(query(collection(db, "studyRooms"), where("isPublic", "==", true), limit(20)))
      .then((snap) => {
        setPublicRooms(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              code: d.id,
              name: String(data.name || "Study Room"),
              wallpaper: String(data.wallpaper || "orbit"),
              hostName: String(data.hostName || "Host"),
              participantCount: Array.isArray(data.participants) ? data.participants.length : 0,
              maxParticipants: Number(data.maxParticipants) || 20,
              locked: Boolean(data.locked),
              requiresPassword: Boolean(data.passwordHash || data.requiresPassword),
            };
          })
        );
      })
      .catch(() => {});
  }, [tab]);

  const tierLimit = SUBSCRIPTION_TIERS[tier].maxParticipants;

  async function handleCreateRoom(event: React.FormEvent) {
    event.preventDefault();
    if (!uid || !auth.currentUser) return;
    const cleanName = roomName.trim();
    if (!cleanName) {
      toast("Enter a session name.", "error");
      return;
    }

    setCreating(true);
    try {
      const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/+$/, "");
      const token = await auth.currentUser.getIdToken();
      let backendHandled = false;

      try {
        const res = await fetch(`${apiBase}/api/rooms`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: cleanName.slice(0, 80),
            maxParticipants: Math.min(tierLimit, Math.max(2, maxParticipants)),
            wallpaper: selectedWallpaper.id,
            password: roomPassword.trim() || undefined,
            isPublic: !roomPassword.trim(),
            micEnabled,
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            room?: { code?: string; micRestrictedNotice?: string | null };
          };
          if (data.room?.code) {
            if (data.room.micRestrictedNotice) toast(data.room.micRestrictedNotice, "info");
            setActiveGroupCode(data.room.code);
            backendHandled = true;
          }
        }
      } catch {
        // Backend offline; allow public-only Firestore fallback below.
      }

      if (backendHandled) return;

      if (roomPassword.trim()) {
        toast(
          "Password-protected rooms require the TraceX backend (tracex-be /api/rooms) for scrypt password hashing.",
          "error"
        );
        return;
      }

      let code = "";
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidate = Array.from({ length: 6 }, () =>
          "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]
        ).join("");
        const existing = await getDoc(doc(db, "studyRooms", candidate));
        if (!existing.exists()) {
          code = candidate;
          break;
        }
      }
      if (!code) {
        toast("Could not generate a unique room code. Please retry.", "error");
        return;
      }

      await setDoc(doc(db, "studyRooms", code), {
        code,
        name: cleanName.slice(0, 80),
        hostUid: uid,
        hostName: userName,
        maxParticipants: Math.min(tierLimit, Math.max(2, maxParticipants)),
        wallpaper: selectedWallpaper.id,
        isPublic: true,
        requiresPassword: false,
        locked: false,
        micEnabled: micEnabled && micEligible,
        participants: [uid],
        blockedUsers: [],
        sharedGoals: [],
        createdAt: Date.now(),
      });

      if (micEnabled && !micEligible) {
        toast("Microphone disabled until 18+ eligibility is verified in Settings.", "info");
      }
      setActiveGroupCode(code);
    } catch (error) {
      console.error("Room creation error", error);
      toast("Could not create study room.", "error");
    } finally {
      setCreating(false);
    }
  }

  async function handleJoinRoom(codeToJoin: string, passwordOverride?: string) {
    const clean = codeToJoin.trim().toUpperCase();
    if (!clean || !uid || !auth.currentUser) return;
    const pwd = passwordOverride ?? joinPassword;

    try {
      const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/+$/, "");
      const token = await auth.currentUser.getIdToken();
      let handledByBackend = false;

      try {
        const res = await fetch(`${apiBase}/api/rooms/${encodeURIComponent(clean)}/join`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ password: pwd }),
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          handledByBackend = true;
          setActiveGroupCode(clean);
        } else if (res.status !== 503 && res.status !== 404) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          toast(err.error || "Could not join room.", "error");
          return;
        }
      } catch {
        // Fallback to direct Firestore for public rooms only.
      }

      if (handledByBackend) return;

      const ref = doc(db, "studyRooms", clean);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        toast("Room code not found.", "error");
        return;
      }
      const data = snap.data();
      if (data.passwordHash || data.requiresPassword) {
        toast("Password-protected rooms require the TraceX backend to verify passwords safely.", "error");
        return;
      }
      if (Array.isArray(data.blockedUsers) && data.blockedUsers.includes(uid)) {
        toast("You are blocked from this room.", "error");
        return;
      }
      const participants = Array.isArray(data.participants) ? data.participants : [];
      if (!participants.includes(uid) && data.locked) {
        toast("This room is locked by the host.", "error");
        return;
      }
      if (!participants.includes(uid) && participants.length >= (Number(data.maxParticipants) || 20)) {
        toast("This room is full.", "error");
        return;
      }
      if (!participants.includes(uid)) {
        await updateDoc(ref, { participants: arrayUnion(uid) });
      }
      setActiveGroupCode(clean);
    } catch {
      toast("Could not join study room.", "error");
    }
  }

  if (inSolo) {
    return <FocusRoom world={selectedWallpaper} tier={tier} onExit={() => setInSolo(false)} />;
  }

  if (activeGroupCode && uid) {
    return (
      <GroupRoomView
        roomCode={activeGroupCode}
        myUid={uid}
        tier={tier}
        micEligible18Plus={micEligible}
        isSupreme={tier === "supreme"}
        onLeave={() => setActiveGroupCode(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div
        className="flex flex-wrap gap-2 rounded-2xl border p-1.5"
        style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        role="tablist"
      >
        {[
          { id: "solo", label: "Solo Session", icon: Focus },
          { id: "create", label: "Create Session", icon: Plus },
          { id: "join", label: "Join Session", icon: Users },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id as Tab)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors"
            style={{
              background: tab === id
                ? "color-mix(in srgb, var(--primary), transparent 88%)"
                : "transparent",
              color: tab === id ? "var(--primary)" : "var(--muted)",
            }}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {tab === "solo" && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {APPROVED_WALLPAPERS.map((wp) => {
              const unlocked = canAccessTier(tier, wp.tier);
              const active = selectedWallpaper.id === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => setSelectedWallpaper(wp)}
                  className="overflow-hidden rounded-2xl border p-4 text-left transition-colors disabled:opacity-55"
                  style={{
                    borderColor: active ? "var(--primary)" : "var(--border)",
                    background: `radial-gradient(circle at 80% 20%, ${wp.accent}24, transparent 58%), linear-gradient(135deg, ${wp.bgFrom}, ${wp.bgTo})`,
                    color: "#F2F1EB",
                  }}
                >
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-300">
                    <span>{wp.tier}</span>
                    {!unlocked && <Lock size={12} />}
                  </div>
                  <p className="mt-5 text-sm font-semibold">{wp.name}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-neutral-300">
                    {wp.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            <div>
              <p className="text-xs" style={{ color: "var(--muted)" }}>Selected approved preset</p>
              <p className="mt-0.5 text-base font-semibold">{selectedWallpaper.name}</p>
            </div>
            <Button onClick={() => setInSolo(true)}>
              Start Solo Session <ArrowRight size={15} />
            </Button>
          </div>
        </div>
      )}

      {tab === "create" && (
        <form
          onSubmit={handleCreateRoom}
          className="tx-card max-w-xl space-y-4 p-6"
        >
          <div>
            <h2 className="text-base font-semibold">Create a group study session</h2>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              Your {SUBSCRIPTION_TIERS[tier].name} plan allows up to {tierLimit} participants per room.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium" htmlFor="room-name">Session name</label>
            <Input
              id="room-name"
              placeholder="Morning Calculus Sprint"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium" htmlFor="room-max">
                Max participants (2–{tierLimit})
              </label>
              <Input
                id="room-max"
                type="number"
                min={2}
                max={tierLimit}
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium" htmlFor="room-pass">
                Password (optional)
              </label>
              <Input
                id="room-pass"
                type="password"
                placeholder="Leave blank for public room"
                value={roomPassword}
                onChange={(e) => setRoomPassword(e.target.value)}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs">
            <input
              type="checkbox"
              checked={micEnabled}
              onChange={(e) => setMicEnabled(e.target.checked)}
              className="accent-[var(--primary)]"
            />
            <span>
              Allow microphone (requires strict 18+ eligibility — currently{" "}
              {micEligible ? "verified" : "not verified"})
            </span>
          </label>

          <Button type="submit" disabled={creating}>
            {creating ? "Creating room..." : "Create & Enter Room"}
          </Button>
        </form>
      )}

      {tab === "join" && (
        <div className="space-y-5">
          <div className="tx-card p-5">
            <p className="text-sm font-semibold">Join by session code</p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              <Input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Enter 6-character code"
                className="max-w-xs font-mono"
              />
              <Input
                type="password"
                value={joinPassword}
                onChange={(e) => setJoinPassword(e.target.value)}
                placeholder="Password (if protected)"
                className="max-w-xs"
              />
              <Button onClick={() => void handleJoinRoom(joinCode)}>Join room</Button>
            </div>
          </div>

          <div className="tx-card p-5">
            <p className="text-sm font-semibold">Public rooms</p>
            {publicRooms.length === 0 ? (
              <p className="mt-3 text-xs" style={{ color: "var(--muted)" }}>
                No public study rooms are active right now. Create one to get started.
              </p>
            ) : (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {publicRooms.map((room) => (
                  <div
                    key={room.code}
                    className="flex items-center justify-between gap-3 rounded-xl border p-4"
                    style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{room.name}</p>
                      <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                        {room.hostName} · {room.participantCount}/{room.maxParticipants} · Code: {room.code}
                      </p>
                    </div>
                    <Button variant="secondary" onClick={() => void handleJoinRoom(room.code)}>
                      Join
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
