"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BellOff,
  Calendar,
  Check,
  Clock,
  Download,
  Flag,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { DndContext, closestCenter, DragEndEvent } from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { sanitizeCsvCell } from "@/lib/security";
import { logUserActivity, moveItemToTrash } from "@/lib/tracex";

export interface StudyTask {
  id: string;
  text: string;
  priority?: "low" | "medium" | "high";
  dueDate?: string;
  reminderTime?: string;
  reminderAt?: number | null;
  displayTime?: string;
  completed?: boolean;
  order?: number;
}

type FilterMode = "all" | "active" | "completed";
type PermissionState = NotificationPermission | "unsupported" | "checking";

function nextReminderTimestamp(time: string): number | null {
  const parts = time.split(":").map(Number);
  if (parts.length !== 2 || parts.some((value) => !Number.isFinite(value))) return null;
  const [hours, minutes] = parts;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  const reminder = new Date();
  reminder.setHours(hours, minutes, 0, 0);
  if (reminder.getTime() <= Date.now() + 15_000) reminder.setDate(reminder.getDate() + 1);
  return reminder.getTime();
}

function formatClockTime(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

function SortableTask({
  task,
  remove,
  toggle,
  editing,
  editValue,
  editDueDate,
  editPriority,
  onEdit,
  onEditValue,
  onEditDueDate,
  onEditPriority,
  onSaveEdit,
  onCancelEdit,
}: {
  task: StudyTask;
  remove: (task: StudyTask) => void;
  toggle: (task: StudyTask) => void;
  editing: boolean;
  editValue: string;
  editDueDate: string;
  editPriority: "low" | "medium" | "high";
  onEdit: (task: StudyTask) => void;
  onEditValue: (value: string) => void;
  onEditDueDate: (value: string) => void;
  onEditPriority: (value: "low" | "medium" | "high") => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: task.id,
  });

  const priorityColor =
    task.priority === "high"
      ? "var(--danger)"
      : task.priority === "low"
        ? "var(--accent)"
        : "var(--warning)";

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        background: "var(--surface)",
        border: "1px solid var(--border)",
      }}
      className="flex items-start justify-between gap-2 rounded-xl p-3 sm:items-center sm:p-4"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${task.text}`}
          className="shrink-0 rounded-md p-1.5 opacity-60 hover:opacity-100"
          style={{ color: "var(--muted)", touchAction: "none" }}
        >
          <GripVertical size={16} />
        </button>
        <input
          type="checkbox"
          checked={Boolean(task.completed)}
          onChange={() => toggle(task)}
          aria-label={`Mark ${task.text}${task.completed ? " incomplete" : " complete"}`}
          className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)] sm:mt-0"
        />
        <div className="min-w-0 flex-1">
          {editing ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                autoFocus
                value={editValue}
                onChange={(event) => onEditValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") onSaveEdit();
                  if (event.key === "Escape") onCancelEdit();
                }}
                aria-label={`Edit ${task.text}`}
                className="h-9 min-w-[140px] flex-1 rounded-lg border px-3 text-xs outline-none"
                style={{
                  background: "var(--surface-solid)",
                  color: "var(--text)",
                  borderColor: "var(--border)",
                }}
              />
              <select
                value={editPriority}
                onChange={(event) =>
                  onEditPriority(event.target.value as "low" | "medium" | "high")
                }
                aria-label="Edit priority"
                className="h-9 rounded-lg border px-2 text-xs"
                style={{
                  background: "var(--surface-solid)",
                  color: "var(--text)",
                  borderColor: "var(--border)",
                }}
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <input
                type="date"
                value={editDueDate}
                onChange={(event) => onEditDueDate(event.target.value)}
                aria-label="Edit due date"
                className="h-9 rounded-lg border px-2 text-xs"
                style={{
                  background: "var(--surface-solid)",
                  color: "var(--text)",
                  borderColor: "var(--border)",
                }}
              />
              <button
                type="button"
                onClick={onSaveEdit}
                aria-label="Save task"
                className="rounded-lg p-2"
                style={{ color: "var(--success)" }}
              >
                <Check size={15} />
              </button>
              <button
                type="button"
                onClick={onCancelEdit}
                aria-label="Cancel editing"
                className="rounded-lg p-2"
                style={{ color: "var(--muted)" }}
              >
                <X size={15} />
              </button>
            </div>
          ) : (
            <>
              <p
                className={
                  task.completed
                    ? "break-words text-sm line-through opacity-50"
                    : "break-words text-sm font-medium"
                }
              >
                {task.text}
              </p>
              <small
                className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]"
                style={{ color: "var(--muted)" }}
              >
                <span className="inline-flex items-center gap-1" style={{ color: priorityColor }}>
                  <Flag size={11} />
                  {task.priority || "medium"}
                </span>
                {task.dueDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar size={11} />
                      {task.dueDate}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{task.displayTime || "No reminder"}</span>
              </small>
            </>
          )}
        </div>
      </div>
      {!editing && (
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => onEdit(task)}
            aria-label={`Edit ${task.text}`}
            className="rounded-lg p-2 transition-colors hover:bg-[var(--surface-hover)]"
            style={{ color: "var(--muted)" }}
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            onClick={() => remove(task)}
            aria-label={`Move ${task.text} to trash`}
            className="rounded-lg p-2 transition-colors hover:bg-[var(--surface-hover)]"
            style={{ color: "var(--muted)" }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

export default function StudyPlanList({ compact = false }: { compact?: boolean }) {
  const [uid, setUid] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [items, setItems] = useState<StudyTask[]>([]);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [task, setTask] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [dueDate, setDueDate] = useState("");
  const [clockOpen, setClockOpen] = useState(false);
  const [clockTime, setClockTime] = useState("18:00");
  const [savedTime, setSavedTime] = useState("");
  const [displayTime, setDisplayTime] = useState("");
  const [notificationPermission, setNotificationPermission] =
    useState<PermissionState>("checking");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingDueDate, setEditingDueDate] = useState("");
  const [editingPriority, setEditingPriority] = useState<"low" | "medium" | "high">("medium");
  const notifiedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return auth.onAuthStateChanged((user) => {
      setUid(user?.uid ?? null);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotificationPermission("unsupported");
      return;
    }
    setNotificationPermission(Notification.permission);
  }, []);

  useEffect(() => {
    setError("");
    setNotice("");
    if (!uid) {
      setItems([]);
      return;
    }
    return onSnapshot(
      query(collection(db, "users", uid, "studyPlans"), orderBy("order")),
      (snapshot) => {
        const nextItems = snapshot.docs.map((document) => ({
          id: document.id,
          ...(document.data() as Omit<StudyTask, "id">),
        }));
        setItems(nextItems);
        setError("");
      },
      (syncError) => {
        console.error("Study plan sync failed", syncError);
        setError("Your study plan could not sync. Check your connection and Firestore rules.");
      }
    );
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      notifiedRef.current = new Set();
      return;
    }
    try {
      const stored = JSON.parse(localStorage.getItem(`tracex:reminders-sent:${uid}`) || "[]");
      notifiedRef.current = new Set(
        Array.isArray(stored) ? stored.filter((v: unknown): v is string => typeof v === "string") : []
      );
    } catch {
      notifiedRef.current = new Set();
    }
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    const checkReminders = () => {
      const now = Date.now();
      items.forEach((item) => {
        const dueAt = item.reminderAt;
        if (
          item.completed ||
          typeof dueAt !== "number" ||
          dueAt > now ||
          now - dueAt > 12 * 60 * 60 * 1000
        ) {
          return;
        }
        const key = `${item.id}:${dueAt}`;
        if (notifiedRef.current.has(key)) return;
        notifiedRef.current.add(key);
        try {
          localStorage.setItem(
            `tracex:reminders-sent:${uid}`,
            JSON.stringify(Array.from(notifiedRef.current).slice(-100))
          );
        } catch {
          // Non-fatal.
        }
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("TraceX study reminder", {
            body: `${item.text} is scheduled now.`,
            tag: `tracex-study-${item.id}`,
          });
          setNotice(`Reminder triggered for: ${item.text}`);
        }
      });
    };
    checkReminders();
    const interval = window.setInterval(checkReminders, 15_000);
    return () => window.clearInterval(interval);
  }, [items, uid]);

  async function enableNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotificationPermission("unsupported");
      return;
    }
    try {
      const permission =
        Notification.permission === "default"
          ? await Notification.requestPermission()
          : Notification.permission;
      setNotificationPermission(permission);
    } catch {
      setNotice("Could not request notification permission.");
    }
  }

  async function addTask() {
    if (saving || !uid) return;
    const trimmed = task.trim();
    if (!trimmed) {
      setError("Enter a task title first.");
      return;
    }
    const reminderAt = savedTime ? nextReminderTimestamp(savedTime) : null;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await addDoc(collection(db, "users", uid, "studyPlans"), {
        text: trimmed.slice(0, 200),
        priority,
        dueDate: dueDate || "",
        reminderTime: savedTime || "",
        reminderAt,
        displayTime: displayTime || "",
        completed: false,
        order: Date.now(),
        createdAt: serverTimestamp(),
      });
      void logUserActivity(uid, {
        category: "study",
        action: "Added study task",
        detail: trimmed.slice(0, 120),
      });
      setTask("");
      setDueDate("");
      setSavedTime("");
      setDisplayTime("");
      setNotice(reminderAt ? "Task and reminder saved." : "Task added.");
    } catch (writeError) {
      console.error("Could not add study task", writeError);
      setError("Could not save task. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  function startEditing(item: StudyTask) {
    setEditingId(item.id);
    setEditingText(item.text);
    setEditingDueDate(item.dueDate || "");
    setEditingPriority(item.priority || "medium");
  }

  async function saveEditing() {
    if (!uid || !editingId) return;
    const trimmed = editingText.trim();
    if (!trimmed) {
      setError("Task title cannot be empty.");
      return;
    }
    try {
      await updateDoc(doc(db, "users", uid, "studyPlans", editingId), {
        text: trimmed.slice(0, 200),
        dueDate: editingDueDate,
        priority: editingPriority,
      });
      void logUserActivity(uid, {
        category: "study",
        action: "Updated study task",
        detail: trimmed.slice(0, 120),
      });
      setEditingId(null);
      setNotice("Task updated.");
    } catch {
      setError("Could not update task.");
    }
  }

  async function toggle(item: StudyTask) {
    if (!uid) return;
    const nextCompleted = !item.completed;
    try {
      await updateDoc(doc(db, "users", uid, "studyPlans", item.id), {
        completed: nextCompleted,
        completedAt: nextCompleted ? Date.now() : null,
      });
      void logUserActivity(uid, {
        category: "study",
        action: nextCompleted ? "Completed task" : "Reopened task",
        detail: item.text.slice(0, 120),
      });
    } catch {
      setError("Could not update task status.");
    }
  }

  async function remove(item: StudyTask) {
    if (!uid) return;
    try {
      await moveItemToTrash(uid, {
        originalType: "studyPlan",
        originalId: item.id,
        title: item.text,
        payload: {
          text: item.text,
          priority: item.priority || "medium",
          dueDate: item.dueDate || "",
          reminderTime: item.reminderTime || "",
          reminderAt: item.reminderAt ?? null,
          displayTime: item.displayTime || "",
          completed: Boolean(item.completed),
          order: item.order ?? Date.now(),
        },
      });
      await deleteDoc(doc(db, "users", uid, "studyPlans", item.id));
      void logUserActivity(uid, {
        category: "trash",
        action: "Moved task to Trash",
        detail: item.text.slice(0, 120),
      });
      setNotice("Moved to Trash. You can restore it anytime.");
    } catch {
      setError("Could not move task to Trash.");
    }
  }

  async function dragEnd(event: DragEndEvent) {
    if (!event.over || event.active.id === event.over.id) return;
    const oldIndex = items.findIndex((item) => item.id === event.active.id);
    const newIndex = items.findIndex((item) => item.id === event.over?.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const previous = items;
    const moved = arrayMove(items, oldIndex, newIndex);
    setItems(moved);
    if (!uid) return;

    try {
      const batch = writeBatch(db);
      moved.forEach((item, index) => {
        batch.update(doc(db, "users", uid, "studyPlans", item.id), { order: index });
      });
      await batch.commit();
    } catch {
      setItems(previous);
      setError("Could not save new task order. Reverted to synced order.");
    }
  }

  function exportTasks(format: "json" | "csv") {
    const content =
      format === "json"
        ? JSON.stringify({ exportedAt: new Date().toISOString(), tasks: items }, null, 2)
        : [
            ["Title", "Priority", "Due Date", "Reminder", "Completed"].join(","),
            ...items.map((t) =>
              [
                sanitizeCsvCell(t.text),
                sanitizeCsvCell(t.priority || "medium"),
                sanitizeCsvCell(t.dueDate || ""),
                sanitizeCsvCell(t.displayTime || ""),
                sanitizeCsvCell(t.completed ? "Yes" : "No"),
              ].join(",")
            ),
          ].join("\n");

    const blob = new Blob([content], {
      type: format === "json" ? "application/json" : "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tracex-study-plan.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const completedCount = useMemo(
    () => items.filter((item) => item.completed).length,
    [items]
  );
  const progressPercent = items.length ? Math.round((completedCount / items.length) * 100) : 0;

  const filteredItems = useMemo(() => {
    if (filter === "active") return items.filter((item) => !item.completed);
    if (filter === "completed") return items.filter((item) => item.completed);
    return items;
  }, [items, filter]);

  return (
    <div className="flex flex-col gap-4">
      {items.length > 0 && (
        <div
          className="rounded-xl border px-4 py-3"
          style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">
              Progress: {completedCount} of {items.length} completed
            </span>
            <span className="font-semibold tabular-nums" style={{ color: "var(--primary)" }}>
              {progressPercent}%
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--border)" }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%`, background: "var(--primary)" }}
            />
          </div>
        </div>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void addTask();
        }}
        className="space-y-2.5"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            value={task}
            onChange={(event) => {
              setTask(event.target.value);
              if (error) setError("");
            }}
            placeholder="Add a study task..."
            aria-label="Study task name"
            className="h-11 min-w-[200px] flex-[1_1_260px] rounded-xl border px-3.5 text-sm outline-none"
            style={{
              background: "var(--surface-solid)",
              color: "var(--text)",
              borderColor: "var(--border)",
            }}
          />
          <select
            value={priority}
            onChange={(event) => setPriority(event.target.value as "low" | "medium" | "high")}
            aria-label="Task priority"
            className="h-11 rounded-xl border px-3 text-xs"
            style={{
              background: "var(--surface-solid)",
              color: "var(--text)",
              borderColor: "var(--border)",
            }}
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          {!compact && (
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              aria-label="Due date"
              className="h-11 rounded-xl border px-3 text-xs"
              style={{
                background: "var(--surface-solid)",
                color: "var(--text)",
                borderColor: "var(--border)",
              }}
            />
          )}
          <button
            type="button"
            onClick={() => setClockOpen(true)}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold hover:bg-[var(--surface-hover)]"
            style={{
              background: "var(--surface)",
              color: "var(--text)",
              borderColor: "var(--border)",
            }}
          >
            <Clock size={14} />
            {displayTime || "Reminder"}
          </button>
          <button
            type="submit"
            disabled={saving || !authReady || !uid}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white hover:brightness-105 disabled:opacity-50"
            style={{ background: "var(--primary)" }}
          >
            <Plus size={15} /> {saving ? "Saving..." : "Add"}
          </button>
        </div>
      </form>

      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5" role="tablist" aria-label="Filter tasks">
            {(["all", "active", "completed"] as FilterMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={filter === mode}
                onClick={() => setFilter(mode)}
                className="rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition-colors"
                style={{
                  borderColor: filter === mode ? "var(--primary)" : "var(--border)",
                  color: filter === mode ? "var(--primary)" : "var(--muted)",
                  background: filter === mode
                    ? "color-mix(in srgb, var(--primary), transparent 90%)"
                    : "transparent",
                }}
              >
                {mode}
              </button>
            ))}
          </div>
          {items.length > 0 && (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => exportTasks("json")}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] hover:bg-[var(--surface-hover)]"
                style={{ borderColor: "var(--border)", color: "var(--muted)" }}
              >
                <Download size={12} /> JSON
              </button>
              <button
                type="button"
                onClick={() => exportTasks("csv")}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] hover:bg-[var(--surface-hover)]"
                style={{ borderColor: "var(--border)", color: "var(--muted)" }}
              >
                <Download size={12} /> CSV
              </button>
            </div>
          )}
        </div>
      )}

      {!compact && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]"
          style={{ borderColor: "var(--border)", background: "var(--background-soft)", color: "var(--muted)" }}
        >
          <span className="flex items-center gap-2">
            {notificationPermission === "granted" ? <Bell size={13} /> : <BellOff size={13} />}
            {notificationPermission === "granted"
              ? "Browser reminders active while TraceX is open."
              : "Enable browser notifications to receive task reminders."}
          </span>
          {notificationPermission !== "granted" && notificationPermission !== "unsupported" && (
            <button
              type="button"
              onClick={() => void enableNotifications()}
              className="font-semibold hover:underline"
              style={{ color: "var(--primary)" }}
            >
              Enable notifications
            </button>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-xs font-medium" style={{ color: "var(--danger)" }}>{error}</p>}
      {notice && <p role="status" aria-live="polite" className="text-xs" style={{ color: "var(--success)" }}>{notice}</p>}

      {clockOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setClockOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Set reminder time"
            className="w-full max-w-xs rounded-2xl border p-5"
            style={{
              background: "var(--surface-solid)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            <h3 className="text-sm font-semibold">Set reminder</h3>
            <input
              type="time"
              value={clockTime}
              onChange={(event) => setClockTime(event.target.value)}
              className="mt-4 h-11 w-full rounded-xl border px-3 text-base"
              style={{
                background: "var(--surface)",
                color: "var(--text)",
                borderColor: "var(--border)",
              }}
            />
            <div className="mt-4 flex justify-between">
              <button
                type="button"
                onClick={() => {
                  setSavedTime("");
                  setDisplayTime("");
                  setClockOpen(false);
                }}
                className="text-xs"
                style={{ color: "var(--muted)" }}
              >
                Clear
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setClockOpen(false)}
                  className="rounded-lg border px-3 py-1.5 text-xs"
                  style={{ borderColor: "var(--border)" }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSavedTime(clockTime);
                    setDisplayTime(formatClockTime(clockTime));
                    setClockOpen(false);
                  }}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                  style={{ background: "var(--primary)" }}
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <DndContext collisionDetection={closestCenter} onDragEnd={dragEnd}>
        <SortableContext
          items={filteredItems.map((item) => item.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="flex flex-col gap-2.5">
            {filteredItems.map((item) => (
              <SortableTask
                key={item.id}
                task={item}
                remove={(t) => void remove(t)}
                toggle={(t) => void toggle(t)}
                editing={editingId === item.id}
                editValue={editingText}
                editDueDate={editingDueDate}
                editPriority={editingPriority}
                onEdit={startEditing}
                onEditValue={setEditingText}
                onEditDueDate={setEditingDueDate}
                onEditPriority={setEditingPriority}
                onSaveEdit={() => void saveEditing()}
                onCancelEdit={() => setEditingId(null)}
              />
            ))}
            {authReady && uid && filteredItems.length === 0 && (
              <div
                className="rounded-xl border px-4 py-8 text-center"
                style={{ borderColor: "var(--border)", background: "var(--surface)" }}
              >
                <p className="text-sm font-semibold">
                  {items.length === 0 ? "No tasks yet" : "No tasks match this filter"}
                </p>
                <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                  {items.length === 0
                    ? "Add a task above to sync across your devices."
                    : "Switch filters to view other tasks."}
                </p>
              </div>
            )}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
