"use client";

import { useEffect, useState } from "react";
import {
  CalendarCheck,
  Lock,
  Mic,
  MicOff,
  Palette,
  Plus,
  ShieldCheck,
  Unlock,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import { arrayUnion, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  APPROVED_WALLPAPERS,
  canAccessTier,
  formatClockTimer,
  SubscriptionTier,
  WallpaperPreset,
} from "@/lib/tracex";
import StudyPlanList from "@/components/StudyPlanList";
import { useToast } from "@/components/ToastProvider";

export type ActiveRoomInfo = {
  code: string;
  name: string;
  hostUid: string;
  maxParticipants: number;
  wallpaper: string;
  locked: boolean;
  micEnabled: boolean;
  participants: string[];
  sharedGoals?: string[];
};

type Props = {
  roomCode: string;
  myUid: string;
  tier: SubscriptionTier;
  micEligible18Plus: boolean;
  isSupreme: boolean;
  onLeave: () => void;
};

export default function GroupRoomView({
  roomCode,
  myUid,
  tier,
  micEligible18Plus,
  isSupreme,
  onLeave,
}: Props) {
  const { toast } = useToast();
  const [room, setRoom] = useState<ActiveRoomInfo | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [dateLabel, setDateLabel] = useState("");
  const [sidebarTab, setSidebarTab] = useState<"participants" | "wallpapers" | "plan">("participants");
  const [goalInput, setGoalInput] = useState("");
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [safetyFilter, setSafetyFilter] = useState(true);

  useEffect(() => {
    setDateLabel(
      new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }).format(new Date())
    );
    const timer = window.setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return onSnapshot(doc(db, "studyRooms", roomCode), (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      if (Array.isArray(d.blockedUsers) && d.blockedUsers.includes(myUid)) {
        toast("You were removed from this room by the host.", "error");
        onLeave();
        return;
      }
      setRoom({
        code: snap.id,
        name: String(d.name || "Study Room"),
        hostUid: String(d.hostUid || ""),
        maxParticipants: Number(d.maxParticipants) || 20,
        wallpaper: String(d.wallpaper || "orbit"),
        locked: Boolean(d.locked),
        micEnabled: Boolean(d.micEnabled),
        participants: Array.isArray(d.participants) ? d.participants : [],
        sharedGoals: Array.isArray(d.sharedGoals) ? d.sharedGoals : [],
      });
    }, () => {
      toast("Lost connection to room updates.", "error");
    });
  }, [roomCode, myUid, onLeave, toast]);

  const isHost = room?.hostUid === myUid;
  const wallpaper: WallpaperPreset =
    APPROVED_WALLPAPERS.find((w) => w.id === room?.wallpaper) || APPROVED_WALLPAPERS[0];

  async function toggleLock() {
    if (!room || !isHost) return;
    try {
      await updateDoc(doc(db, "studyRooms", room.code), { locked: !room.locked });
      toast(!room.locked ? "Room locked." : "Room unlocked.", "info");
    } catch {
      toast("Could not update room lock.", "error");
    }
  }

  async function changeWallpaper(id: string) {
    if (!room || !isHost) return;
    const target = APPROVED_WALLPAPERS.find((w) => w.id === id);
    if (!target) return;
    if (!canAccessTier(tier, target.tier)) {
      toast(`${target.name} requires ${target.tier} tier.`, "error");
      return;
    }
    try {
      await updateDoc(doc(db, "studyRooms", room.code), { wallpaper: id });
    } catch {
      toast("Could not change wallpaper.", "error");
    }
  }

  async function addGoal(event: React.FormEvent) {
    event.preventDefault();
    if (!room || !goalInput.trim()) return;
    try {
      await updateDoc(doc(db, "studyRooms", room.code), {
        sharedGoals: arrayUnion(goalInput.trim().slice(0, 120)),
      });
      setGoalInput("");
    } catch {
      toast("Could not add shared goal.", "error");
    }
  }

  async function toggleMic() {
    if (!micEligible18Plus || !room?.micEnabled) {
      toast("Microphone requires verified 18+ eligibility and host permission.", "error");
      return;
    }
    if (!micOn) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        setMicOn(true);
        toast("Microphone permission verified. Live audio relay requires WebRTC/TURN server setup.", "info");
      } catch {
        toast("Microphone permission denied.", "error");
      }
    } else {
      setMicOn(false);
    }
  }

  async function toggleCamera() {
    if (!camOn) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach((t) => t.stop());
        setCamOn(true);
        toast("Camera permission verified (silent mode). Live peer video requires WebRTC/TURN setup.", "info");
      } catch {
        toast("Camera permission denied.", "error");
      }
    } else {
      setCamOn(false);
    }
  }

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3"
        style={{ borderColor: "var(--border)", background: "var(--surface)" }}
      >
        {/* Top-left: Timer & Date */}
        <div>
          <p className="font-mono text-lg font-semibold tabular-nums">{formatClockTimer(elapsed)}</p>
          <p className="text-[10px]" style={{ color: "var(--muted)" }}>
            {dateLabel ? `${dateLabel} · ` : ""}Code: {roomCode}
          </p>
        </div>

        {/* Top-right: Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(roomCode);
              toast(`Room code ${roomCode} copied.`, "success");
            }}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs hover:bg-[var(--surface-hover)]"
            style={{ borderColor: "var(--border)" }}
          >
            <Plus size={13} /> Invite
          </button>
          {isHost && (
            <button
              type="button"
              onClick={() => void toggleLock()}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs hover:bg-[var(--surface-hover)]"
              style={{ borderColor: "var(--border)" }}
            >
              {room?.locked ? <Lock size={13} /> : <Unlock size={13} />}
              {room?.locked ? "Locked" : "Lock room"}
            </button>
          )}
          <button
            type="button"
            onClick={() => void toggleMic()}
            aria-label="Toggle microphone"
            className="rounded-lg border p-2 hover:bg-[var(--surface-hover)]"
            style={{ borderColor: "var(--border)", color: micOn ? "var(--success)" : "var(--muted)" }}
          >
            {micOn ? <Mic size={14} /> : <MicOff size={14} />}
          </button>
          <button
            type="button"
            onClick={() => void toggleCamera()}
            aria-label="Toggle camera"
            className="rounded-lg border p-2 hover:bg-[var(--surface-hover)]"
            style={{ borderColor: "var(--border)", color: camOn ? "var(--success)" : "var(--muted)" }}
          >
            {camOn ? <Video size={14} /> : <VideoOff size={14} />}
          </button>
          <button
            type="button"
            onClick={() => setSafetyFilter((v) => !v)}
            aria-pressed={safetyFilter}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs"
            style={{
              borderColor: safetyFilter ? "var(--success)" : "var(--border)",
              color: safetyFilter ? "var(--success)" : "var(--muted)",
            }}
          >
            <ShieldCheck size={13} /> Safety {safetyFilter ? "On" : "Off"}
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{ borderColor: "var(--border)", color: "var(--danger)" }}
          >
            Leave
          </button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div
          className="flex min-h-[380px] flex-col justify-between rounded-2xl border p-6"
          style={{
            borderColor: "var(--border)",
            background: `radial-gradient(circle at 75% 25%, ${wallpaper.accent}24, transparent 55%), linear-gradient(135deg, ${wallpaper.bgFrom}, ${wallpaper.bgTo})`,
            color: "#F2F1EB",
          }}
        >
          <div>
            <h2 className="text-2xl font-semibold">{room?.name || "Loading room..."}</h2>
            <p className="mt-1 text-xs text-neutral-300">
              {room?.participants.length || 0} / {room?.maxParticipants || 20} participants · {wallpaper.name}
              {isSupreme ? " · Breakout rooms ready" : ""}
            </p>
          </div>

          <div className="my-6 rounded-xl border border-white/10 bg-black/35 p-4 text-xs leading-relaxed text-neutral-300">
            Room membership, locks, wallpapers, and shared goals sync live via Firestore.
            Real-time peer audio/video streams require configuring a WebRTC signaling and TURN relay server.
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Shared goals
            </p>
            <ul className="mt-2 space-y-1 text-xs text-neutral-200">
              {(room?.sharedGoals || []).length === 0 ? (
                <li className="text-neutral-400">No shared goals yet.</li>
              ) : (
                room?.sharedGoals?.map((goal, idx) => <li key={idx}>• {goal}</li>)
              )}
            </ul>
            <form onSubmit={addGoal} className="mt-3 flex gap-2">
              <input
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                placeholder="Add a shared goal..."
                className="h-9 flex-1 rounded-lg border border-white/20 bg-black/40 px-3 text-xs text-white"
              />
              <button
                type="submit"
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                style={{ background: "var(--primary)" }}
              >
                Add
              </button>
            </form>
          </div>
        </div>

        <aside className="tx-card flex flex-col p-4">
          <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl border p-1" style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}>
            {[
              { id: "participants", label: "People", icon: Users },
              { id: "wallpapers", label: "Space", icon: Palette },
              { id: "plan", label: "Plan", icon: CalendarCheck },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSidebarTab(id as "participants" | "wallpapers" | "plan")}
                className="flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium"
                style={{
                  background: sidebarTab === id ? "var(--surface)" : "transparent",
                  color: sidebarTab === id ? "var(--primary)" : "var(--muted)",
                }}
              >
                <Icon size={12} /> {label}
              </button>
            ))}
          </div>

          {sidebarTab === "participants" && (
            <div className="space-y-2 text-xs">
              {(room?.participants || []).map((pUid, idx) => (
                <div
                  key={pUid}
                  className="flex items-center justify-between rounded-lg border px-3 py-2"
                  style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
                >
                  <span>
                    Participant {idx + 1}
                    {pUid === room?.hostUid ? " (Host)" : pUid === myUid ? " (You)" : ""}
                  </span>
                </div>
              ))}
            </div>
          )}

          {sidebarTab === "wallpapers" && (
            <div className="grid grid-cols-2 gap-2">
              {APPROVED_WALLPAPERS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => void changeWallpaper(wp.id)}
                  className="rounded-xl border p-2.5 text-left text-[11px] disabled:opacity-60"
                  style={{
                    borderColor: wp.id === room?.wallpaper ? "var(--primary)" : "var(--border)",
                    background: `linear-gradient(135deg, ${wp.bgFrom}, ${wp.bgTo})`,
                    color: "#F2F1EB",
                  }}
                >
                  <span className="block font-semibold">{wp.name}</span>
                  <span className="text-[10px] text-neutral-300 capitalize">{wp.tier}</span>
                </button>
              ))}
            </div>
          )}

          {sidebarTab === "plan" && <StudyPlanList compact />}
        </aside>
      </div>
    </div>
  );
}
