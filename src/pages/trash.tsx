"use client";

import { useEffect, useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import AppShell from "@/components/AppShell";
import Button from "@/components/Button";
import ConfirmDialog from "@/components/ConfirmDialog";
import PageHeader from "@/components/PageHeader";
import SectionCard from "@/components/SectionCard";
import { useToast } from "@/components/ToastProvider";
import { auth, db } from "@/lib/firebase";
import { logUserActivity, TrashItem } from "@/lib/tracex";

export default function TrashPage() {
  const { toast } = useToast();
  const [uid, setUid] = useState<string | null>(null);
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<TrashItem | null>(null);
  const [confirmEmptyAll, setConfirmEmptyAll] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let unsubDb: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      unsubDb?.();
      setUid(user?.uid ?? null);
      if (!user) {
        setItems([]);
        setLoading(false);
        return;
      }
      unsubDb = onSnapshot(
        query(collection(db, "users", user.uid, "trash"), orderBy("deletedAt", "desc")),
        (snap) => {
          setItems(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TrashItem, "id">) }))
          );
          setError("");
          setLoading(false);
        },
        (err) => {
          console.error("Trash sync error:", err);
          setError("Could not load Trash. Check your Firestore access rules.");
          setLoading(false);
        }
      );
    });
    return () => {
      unsubAuth();
      unsubDb?.();
    };
  }, []);

  async function restoreItem(item: TrashItem) {
    if (!uid) return;
    setBusy(true);
    try {
      if (item.originalType === "studyPlan") {
        await addDoc(collection(db, "users", uid, "studyPlans"), {
          ...item.payload,
          order: Date.now(),
          restoredAt: serverTimestamp(),
        });
      }
      await deleteDoc(doc(db, "users", uid, "trash", item.id));
      void logUserActivity(uid, {
        category: "trash",
        action: "Restored item",
        detail: item.title,
      });
      toast(`Restored "${item.title}".`, "success");
    } catch {
      toast("Could not restore item.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function deleteForever() {
    if (!uid || !confirmDelete) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, "users", uid, "trash", confirmDelete.id));
      void logUserActivity(uid, {
        category: "trash",
        action: "Permanently deleted item",
        detail: confirmDelete.title,
      });
      toast("Item permanently deleted.", "success");
    } catch {
      toast("Could not delete item.", "error");
    } finally {
      setBusy(false);
      setConfirmDelete(null);
    }
  }

  async function emptyTrash() {
    if (!uid || items.length === 0) return;
    setBusy(true);
    try {
      const batch = writeBatch(db);
      items.forEach((item) => batch.delete(doc(db, "users", uid, "trash", item.id)));
      await batch.commit();
      void logUserActivity(uid, {
        category: "trash",
        action: "Emptied Trash",
        detail: `${items.length} item(s) permanently removed`,
      });
      toast("Trash emptied.", "success");
    } catch {
      toast("Could not empty Trash.", "error");
    } finally {
      setBusy(false);
      setConfirmEmptyAll(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Trash"
        subtitle="Restore recently deleted items or remove them permanently."
        rightSlot={
          items.length > 0 ? (
            <Button variant="secondary" onClick={() => setConfirmEmptyAll(true)} disabled={busy}>
              <Trash2 size={14} /> Empty Trash
            </Button>
          ) : undefined
        }
      />

      <SectionCard>
        {error && <p role="alert" className="mb-3 text-xs" style={{ color: "var(--danger)" }}>{error}</p>}
        {loading ? (
          <p className="py-10 text-center text-xs" style={{ color: "var(--muted)" }}>Loading Trash...</p>
        ) : items.length === 0 ? (
          <div className="py-12 text-center">
            <Trash2 size={24} className="mx-auto" style={{ color: "var(--muted)" }} />
            <p className="mt-3 text-sm font-semibold">Trash is empty</p>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              Deleted study tasks appear here so you can recover them if needed.
            </p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--border)" }}>
            {items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.title}</p>
                  <p className="mt-0.5 text-[11px]" style={{ color: "var(--muted)" }}>
                    {item.originalType} · Deleted{" "}
                    {new Intl.DateTimeFormat(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    }).format(new Date(item.deletedAt))}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => void restoreItem(item)} disabled={busy}>
                    <RotateCcw size={13} /> Restore
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setConfirmDelete(item)}
                    disabled={busy}
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 size={13} /> Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Permanently delete item?"
        description={`"${confirmDelete?.title || ""}" will be removed permanently and cannot be restored.`}
        confirmLabel="Delete forever"
        danger
        busy={busy}
        onConfirm={() => void deleteForever()}
        onCancel={() => setConfirmDelete(null)}
      />

      <ConfirmDialog
        open={confirmEmptyAll}
        title="Empty Trash?"
        description={`This permanently deletes all ${items.length} item(s) in Trash. This action cannot be undone.`}
        confirmLabel="Empty Trash"
        danger
        busy={busy}
        onConfirm={() => void emptyTrash()}
        onCancel={() => setConfirmEmptyAll(false)}
      />
    </AppShell>
  );
}
