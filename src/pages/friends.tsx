"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import {
  Ban,
  Check,
  Copy,
  Send,
  Share2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import AppShell from "@/components/AppShell";
import Button from "@/components/Button";
import Input from "@/components/Input";
import PageHeader from "@/components/PageHeader";
import SectionCard from "@/components/SectionCard";
import Toggle from "@/components/Toggle";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { auth, db } from "@/lib/firebase";
import {
  generateTraceXId,
  getDisplayTraceXId,
  logUserActivity,
} from "@/lib/tracex";

interface FriendProfile {
  uid: string;
  name: string;
  tracexId: string;
  status: "Online" | "Offline";
  activeRoomCode?: string;
  shareStudyPlan?: boolean;
}

interface FriendRequest {
  uid: string;
  name: string;
  tracexId: string;
}

interface MotivationCard {
  id: string;
  fromName: string;
  message: string;
  createdAt: number;
}

const QUICK_MOTIVATIONS = [
  "Keep pushing through this study block.",
  "One focused hour beats five distracted ones.",
  "You are closer than you think. Stay consistent.",
];

export default function Friends() {
  const router = useRouter();
  const { toast } = useToast();
  const [myUid, setMyUid] = useState<string | null>(null);
  const [myTraceId, setMyTraceId] = useState("");
  const [myName, setMyName] = useState("");
  const [sharePlan, setSharePlan] = useState(false);

  const [searchId, setSearchId] = useState("");
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchErr, setSearchErr] = useState("");
  const [copied, setCopied] = useState(false);

  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [friends, setFriends] = useState<FriendProfile[]>([]);
  const [motivations, setMotivations] = useState<MotivationCard[]>([]);
  const [motivateTarget, setMotivateTarget] = useState<FriendProfile | null>(null);
  const [motivateText, setMotivateText] = useState(QUICK_MOTIVATIONS[0]);
  const [removeTarget, setRemoveTarget] = useState<FriendProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setLoading(false);
        return;
      }
      setMyUid(user.uid);
      try {
        const ref = doc(db, "users", user.uid);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          const generatedId = generateTraceXId();
          const name = user.displayName || user.email?.split("@")[0] || "TraceX Student";
          await setDoc(ref, {
            uid: user.uid,
            name,
            email: user.email || "",
            tracexId: generatedId,
            hideOnlineStatus: false,
            hideTraceXId: false,
            shareStudyPlan: false,
            status: "Online",
            friends: [],
            sentReqs: [],
            receivedReqs: [],
            blockedUsers: [],
            createdAt: Date.now(),
          });
          setMyName(name);
          setMyTraceId(generatedId);
        } else {
          const data = snap.data() as Record<string, unknown>;
          setMyTraceId(getDisplayTraceXId(data));
          setMyName(String(data.name || ""));
          setSharePlan(Boolean(data.shareStudyPlan));
          await updateDoc(ref, {
            status: data.hideOnlineStatus ? "Offline" : "Online",
          });
        }
      } catch (error) {
        console.error("Failed to initialize Friends profile", error);
        toast("Could not load your profile details.", "error");
      } finally {
        setLoading(false);
      }
    });

    const handleUnload = () => {
      if (auth.currentUser) {
        void updateDoc(doc(db, "users", auth.currentUser.uid), { status: "Offline" }).catch(() => {});
      }
    };
    window.addEventListener("beforeunload", handleUnload);
    return () => {
      unsub();
      window.removeEventListener("beforeunload", handleUnload);
    };
  }, [toast]);

  // Listen to my friend/request lists and subscribe to each friend's status properly keyed by UIDs.
  useEffect(() => {
    if (!myUid) return;
    let active = true;
    let friendStatusUnsubs: Array<() => void> = [];

    const unsubMe = onSnapshot(doc(db, "users", myUid), async (snap) => {
      if (!snap.exists() || !active) return;
      const data = snap.data() as Record<string, unknown>;
      const receivedUids = Array.isArray(data.receivedReqs)
        ? data.receivedReqs.filter((id): id is string => typeof id === "string")
        : [];
      const friendUids = Array.isArray(data.friends)
        ? data.friends.filter((id): id is string => typeof id === "string")
        : [];

      try {
        const reqDocs = await Promise.all(receivedUids.map((uid) => getDoc(doc(db, "users", uid))));
        if (!active) return;
        setRequests(
          reqDocs
            .filter((s) => s.exists())
            .map((s) => {
              const d = s.data() as Record<string, unknown>;
              return {
                uid: s.id,
                name: String(d.name || "TraceX Student"),
                tracexId: getDisplayTraceXId(d),
              };
            })
        );

        const friendDocs = await Promise.all(friendUids.map((uid) => getDoc(doc(db, "users", uid))));
        if (!active) return;
        setFriends(
          friendDocs
            .filter((s) => s.exists())
            .map((s) => {
              const d = s.data() as Record<string, unknown>;
              return {
                uid: s.id,
                name: String(d.name || "TraceX Student"),
                tracexId: getDisplayTraceXId(d),
                status: d.hideOnlineStatus ? "Offline" : d.status === "Online" ? "Online" : "Offline",
                activeRoomCode: typeof d.activeRoomCode === "string" ? d.activeRoomCode : "",
                shareStudyPlan: Boolean(d.shareStudyPlan),
              };
            })
        );

        friendStatusUnsubs.forEach((u) => u());
        friendStatusUnsubs = friendUids.map((fUid) =>
          onSnapshot(doc(db, "users", fUid), (fSnap) => {
            if (!fSnap.exists() || !active) return;
            const fd = fSnap.data() as Record<string, unknown>;
            const nextStatus = fd.hideOnlineStatus
              ? "Offline"
              : fd.status === "Online"
                ? "Online"
                : "Offline";
            setFriends((prev) =>
              prev.map((item) =>
                item.uid === fUid
                  ? {
                      ...item,
                      status: nextStatus,
                      activeRoomCode:
                        typeof fd.activeRoomCode === "string" ? fd.activeRoomCode : "",
                    }
                  : item
              )
            );
          })
        );
      } catch (err) {
        console.error("Friends sync failed", err);
      }
    });

    const unsubMotivations = onSnapshot(
      query(
        collection(db, "users", myUid, "motivations"),
        orderBy("createdAt", "desc"),
        limit(10)
      ),
      (snap) => {
        if (!active) return;
        setMotivations(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MotivationCard, "id">),
          }))
        );
      },
      () => {
        // Motivations collection may be restricted by rules.
      }
    );

    return () => {
      active = false;
      unsubMe();
      unsubMotivations();
      friendStatusUnsubs.forEach((u) => u());
    };
  }, [myUid]);

  async function handleCopy() {
    if (!myTraceId) return;
    try {
      await navigator.clipboard.writeText(myTraceId);
      setCopied(true);
      toast("TraceX ID copied to clipboard.", "success");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast("Clipboard access unavailable.", "error");
    }
  }

  async function toggleSharePlan(next: boolean) {
    if (!myUid) return;
    setSharePlan(next);
    try {
      await setDoc(doc(db, "users", myUid), { shareStudyPlan: next }, { merge: true });
      toast(
        next ? "Study plan sharing enabled for accepted friends." : "Study plan is now private.",
        "success"
      );
    } catch {
      setSharePlan(!next);
      toast("Could not update sharing preference.", "error");
    }
  }

  async function sendRequest(event: React.FormEvent) {
    event.preventDefault();
    setSearchErr("");
    if (!myUid) return;

    const id = searchId.trim().toUpperCase();
    if (!id) {
      setSearchErr("Enter a TraceX ID (for example TRX-XXXXXX).");
      return;
    }
    if (id === myTraceId.toUpperCase()) {
      setSearchErr("You cannot add your own account.");
      return;
    }

    setSearchBusy(true);
    try {
      let snap = await getDocs(query(collection(db, "users"), where("tracexId", "==", id)));
      if (snap.empty) {
        snap = await getDocs(query(collection(db, "users"), where("traceId", "==", id)));
      }
      if (snap.empty) {
        setSearchErr("No user found with that TraceX ID.");
        return;
      }

      const targetDoc = snap.docs[0];
      const targetUid = targetDoc.id;
      const targetData = targetDoc.data() as Record<string, unknown>;

      if (targetData.hideTraceXId) {
        setSearchErr("This user has disabled discovery by TraceX ID.");
        return;
      }
      if (Array.isArray(targetData.blockedUsers) && targetData.blockedUsers.includes(myUid)) {
        setSearchErr("Unable to send request to this user.");
        return;
      }
      if (Array.isArray(targetData.friends) && targetData.friends.includes(myUid)) {
        setSearchErr("You are already connected with this user.");
        return;
      }
      if (Array.isArray(targetData.receivedReqs) && targetData.receivedReqs.includes(myUid)) {
        setSearchErr("Friend request already sent.");
        return;
      }

      await updateDoc(doc(db, "users", targetUid), { receivedReqs: arrayUnion(myUid) });
      await updateDoc(doc(db, "users", myUid), { sentReqs: arrayUnion(targetUid) });
      void logUserActivity(myUid, {
        category: "friends",
        action: "Sent friend request",
        detail: id,
      });
      setSearchId("");
      toast(`Friend request sent to ${String(targetData.name || id)}.`, "success");
    } catch (error) {
      console.error("Send friend request error", error);
      setSearchErr("Could not send request. Check permissions and try again.");
    } finally {
      setSearchBusy(false);
    }
  }

  async function acceptRequest(req: FriendRequest) {
    if (!myUid) return;
    try {
      await updateDoc(doc(db, "users", myUid), {
        friends: arrayUnion(req.uid),
        receivedReqs: arrayRemove(req.uid),
      });
      await updateDoc(doc(db, "users", req.uid), {
        friends: arrayUnion(myUid),
        sentReqs: arrayRemove(myUid),
      });
      void logUserActivity(myUid, {
        category: "friends",
        action: "Accepted friend request",
        detail: req.name,
      });
      toast(`You are now connected with ${req.name}.`, "success");
    } catch {
      toast("Could not accept friend request.", "error");
    }
  }

  async function rejectRequest(req: FriendRequest) {
    if (!myUid) return;
    try {
      await updateDoc(doc(db, "users", myUid), { receivedReqs: arrayRemove(req.uid) });
      await updateDoc(doc(db, "users", req.uid), { sentReqs: arrayRemove(myUid) });
      toast("Request declined.", "info");
    } catch {
      toast("Could not decline request.", "error");
    }
  }

  async function confirmRemoveFriend() {
    if (!myUid || !removeTarget) return;
    try {
      await updateDoc(doc(db, "users", myUid), { friends: arrayRemove(removeTarget.uid) });
      await updateDoc(doc(db, "users", removeTarget.uid), { friends: arrayRemove(myUid) });
      void logUserActivity(myUid, {
        category: "friends",
        action: "Removed friend",
        detail: removeTarget.name,
      });
      toast(`Removed ${removeTarget.name}.`, "info");
    } catch {
      toast("Could not remove friend.", "error");
    } finally {
      setRemoveTarget(null);
    }
  }

  async function blockUser(friend: FriendProfile) {
    if (!myUid) return;
    try {
      await updateDoc(doc(db, "users", myUid), {
        blockedUsers: arrayUnion(friend.uid),
        friends: arrayRemove(friend.uid),
      });
      await updateDoc(doc(db, "users", friend.uid), {
        friends: arrayRemove(myUid),
      });
      toast(`Blocked ${friend.name}.`, "info");
    } catch {
      toast("Could not block user.", "error");
    }
  }

  async function sendMotivation() {
    if (!myUid || !motivateTarget) return;
    const text = motivateText.trim().slice(0, 200);
    if (!text) return;
    try {
      await addDoc(collection(db, "users", motivateTarget.uid, "motivations"), {
        fromUid: myUid,
        fromName: myName || "Friend",
        message: text,
        createdAt: Date.now(),
      });
      toast(`Motivation card sent to ${motivateTarget.name}.`, "success");
      setMotivateTarget(null);
    } catch {
      toast("Could not send motivation card.", "error");
    }
  }

  if (loading) {
    return (
      <AppShell>
        <PageHeader title="Friends" subtitle="Connect with study partners using TraceX IDs." />
        <p className="py-10 text-xs" style={{ color: "var(--muted)" }}>Loading friends...</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        title="Friends"
        subtitle="Add study partners by TraceX ID, share motivation, and join public rooms."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Your TraceX ID" description="Share this 10-character ID with trusted study partners.">
          <div className="flex flex-wrap items-center gap-3">
            <code
              className="rounded-xl border px-4 py-2 font-mono text-base font-bold tracking-widest"
              style={{ background: "var(--background-soft)", borderColor: "var(--border)" }}
            >
              {myTraceId || "Generating..."}
            </code>
            <Button variant="secondary" onClick={() => void handleCopy()} disabled={!myTraceId}>
              <Copy size={14} /> {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--border)" }}>
            <Toggle
              checked={sharePlan}
              onChange={(v) => void toggleSharePlan(v)}
              label="Allow accepted friends to see study plan progress"
              description="Off by default. Your private task titles remain protected."
            />
          </div>
        </SectionCard>

        <SectionCard title="Add Friend" description="Enter a friend's TraceX ID to send a connection request.">
          <form onSubmit={sendRequest} className="flex flex-col gap-2.5 sm:flex-row">
            <Input
              placeholder="TRX-XXXXXX"
              value={searchId}
              onChange={(e) => {
                setSearchId(e.target.value.toUpperCase());
                setSearchErr("");
              }}
            />
            <Button type="submit" disabled={searchBusy} className="shrink-0">
              <UserPlus size={14} /> {searchBusy ? "Sending..." : "Send request"}
            </Button>
          </form>
          {searchErr && <p role="alert" className="mt-2 text-xs" style={{ color: "var(--danger)" }}>{searchErr}</p>}
        </SectionCard>
      </div>

      {requests.length > 0 && (
        <SectionCard title="Incoming requests" description="Review pending invitations.">
          <div className="grid gap-3 md:grid-cols-2">
            {requests.map((req) => (
              <div
                key={req.uid}
                className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3"
                style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{req.name}</p>
                  <p className="font-mono text-[11px]" style={{ color: "var(--muted)" }}>{req.tracexId}</p>
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => void acceptRequest(req)}>
                    <Check size={14} /> Accept
                  </Button>
                  <Button variant="ghost" onClick={() => void rejectRequest(req)}>
                    <X size={14} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <SectionCard title="Friends list" description="Status updates live while privacy settings are respected.">
        {friends.length === 0 ? (
          <div className="py-10 text-center">
            <Users size={24} className="mx-auto" style={{ color: "var(--muted)" }} />
            <p className="mt-3 text-sm font-semibold">No friends yet</p>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              Share your TraceX ID or add a classmate above.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {friends.map((friend) => (
              <div
                key={friend.uid}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
                style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        background:
                          friend.status === "Online" ? "var(--success)" : "var(--muted)",
                      }}
                    />
                    <p className="truncate text-sm font-semibold">{friend.name}</p>
                  </div>
                  <p className="mt-0.5 font-mono text-[11px]" style={{ color: "var(--muted)" }}>
                    {friend.tracexId} · {friend.status}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {friend.activeRoomCode && (
                    <Button
                      variant="secondary"
                      onClick={() => void router.push(`/sessions?tab=join&code=${friend.activeRoomCode}`)}
                    >
                      <Share2 size={13} /> Join room
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setMotivateTarget(friend);
                      setMotivateText(QUICK_MOTIVATIONS[0]);
                    }}
                  >
                    <Send size={13} /> Motivate
                  </Button>
                  <button
                    type="button"
                    onClick={() => setRemoveTarget(friend)}
                    aria-label={`Remove ${friend.name}`}
                    className="rounded-lg p-2 hover:bg-[var(--surface-hover)]"
                    style={{ color: "var(--muted)" }}
                  >
                    <UserMinus size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void blockUser(friend)}
                    aria-label={`Block ${friend.name}`}
                    className="rounded-lg p-2 hover:bg-[var(--surface-hover)]"
                    style={{ color: "var(--danger)" }}
                  >
                    <Ban size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Motivation cards" description="Encouragement received from your friends.">
        {motivations.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            No motivation cards yet.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {motivations.map((card) => (
              <div
                key={card.id}
                className="rounded-xl border p-4"
                style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
              >
                <p className="text-sm leading-relaxed">{card.message}</p>
                <p className="mt-2 text-[11px]" style={{ color: "var(--muted)" }}>
                  From {card.fromName}
                </p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {motivateTarget && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMotivateTarget(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border p-6" style={{ background: "var(--surface-solid)", borderColor: "var(--border)" }}>
            <h3 className="text-base font-semibold">Send motivation to {motivateTarget.name}</h3>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_MOTIVATIONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMotivateText(preset)}
                  className="rounded-lg border px-2.5 py-1 text-[11px] hover:bg-[var(--surface-hover)]"
                  style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              value={motivateText}
              onChange={(e) => setMotivateText(e.target.value)}
              maxLength={200}
              rows={3}
              className="mt-3 w-full rounded-xl border p-3 text-xs"
              style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setMotivateTarget(null)}>Cancel</Button>
              <Button onClick={() => void sendMotivation()}>Send card</Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove friend?"
        description={`Remove ${removeTarget?.name || ""} from your friends list? You can re-add them later using their TraceX ID.`}
        confirmLabel="Remove"
        danger
        onConfirm={() => void confirmRemoveFriend()}
        onCancel={() => setRemoveTarget(null)}
      />
    </AppShell>
  );
}