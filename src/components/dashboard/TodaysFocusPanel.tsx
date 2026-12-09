"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyTask } from "@/hooks/useDailyTasks";
import DashboardCard, { LinkOut } from "./DashboardCard";

const PRIORITY_DOT: Record<DailyTask["priority"], string> = {
  high: "bg-[#c0604f]",
  medium: "bg-muted-gold",
  low: "bg-accent-sage",
};

export default function TodaysFocusPanel({
  tasks,
  refreshTasks,
  onViewReading,
}: {
  tasks: DailyTask[];
  refreshTasks: () => void;
  onViewReading?: () => void;
}) {
  const [quickAdd, setQuickAdd] = useState("");
  const [adding, setAdding] = useState(false);
  const addingRef = useRef(false); // synchronous guard — see useChat.ts busyRef for why
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [suggestion, setSuggestion] = useState<{ orderedIds: number[]; message: string } | null>(null);
  const [completedOpen, setCompletedOpen] = useState(false);
  const [justCompleted, setJustCompleted] = useState<{ id: number; title: string } | null>(null);
  const [confirmRemoveJustCompleted, setConfirmRemoveJustCompleted] = useState(false);
  const quickAddRef = useRef<HTMLInputElement>(null);

  const active = tasks.filter((t) => t.status === "todo" || t.status === "in_progress");
  const completed = tasks.filter((t) => t.status === "completed");
  const postponed = tasks.filter((t) => t.status === "postponed");
  const pct = tasks.length === 0 ? 0 : Math.round((completed.length / tasks.length) * 100);

  useEffect(() => {
    fetch("/api/daily-tasks/suggest")
      .then((r) => r.json())
      .then(setSuggestion)
      .catch(() => {});
  }, [tasks.length]);

  async function patchTask(id: number, patch: Record<string, unknown>) {
    await fetch("/api/daily-tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    refreshTasks();
  }

  async function addTask() {
    if (!quickAdd.trim() || addingRef.current) return;
    addingRef.current = true;
    setAdding(true);
    try {
      await fetch("/api/daily-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: quickAdd.trim() }),
      });
      setQuickAdd("");
      refreshTasks();
    } finally {
      setAdding(false);
      addingRef.current = false;
    }
  }

  async function deleteTask(id: number) {
    await fetch(`/api/daily-tasks?id=${id}`, { method: "DELETE" });
    setConfirmDeleteId(null);
    if (justCompleted?.id === id) setJustCompleted(null);
    refreshTasks();
  }

  async function completeTask(t: DailyTask) {
    await patchTask(t.id, { status: "completed" });
    setConfirmRemoveJustCompleted(false);
    setJustCompleted({ id: t.id, title: t.title });
  }

  function focusQuickAdd() {
    setJustCompleted(null);
    setConfirmRemoveJustCompleted(false);
    quickAddRef.current?.focus();
  }

  function openCompletedHistory() {
    setJustCompleted(null);
    setConfirmRemoveJustCompleted(false);
    setCompletedOpen(true);
  }

  function startEdit(t: DailyTask) {
    setEditingId(t.id);
    setEditTitle(t.title);
  }

  async function saveEdit() {
    if (editingId && editTitle.trim()) await patchTask(editingId, { title: editTitle.trim() });
    setEditingId(null);
  }

  async function move(id: number, dir: -1 | 1) {
    const idx = active.findIndex((t) => t.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= active.length) return;
    const a = active[idx];
    const b = active[swapIdx];
    await fetch("/api/daily-tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reorder: [{ id: a.id, order: b.order }, { id: b.id, order: a.order }] }),
    });
    refreshTasks();
  }

  async function applySuggestion() {
    if (!suggestion) return;
    await fetch("/api/daily-tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reorder: suggestion.orderedIds.map((id, i) => ({ id, order: i })) }),
    });
    refreshTasks();
  }

  return (
    <DashboardCard
      title="Today's Focus"
      action={onViewReading ? <LinkOut onClick={onViewReading}>Reading journey</LinkOut> : undefined}
    >
      {tasks.length === 0 ? (
        <p className="text-sm text-text-secondary">No tasks yet today — plan your day above to get started.</p>
      ) : (
        <>
          <div className="mb-3 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-light-sage">
              <div className="h-full rounded-full bg-accent-sage" style={{ width: `${pct}%` }} />
            </div>
            <span className="shrink-0 text-xs text-text-muted">
              {completed.length}/{tasks.length} done · {pct}%
            </span>
          </div>

          {suggestion?.message && active.length > 1 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-pale-lavender/50 px-3 py-2 text-xs text-text-body">
              <span>{suggestion.message}</span>
              <button onClick={applySuggestion} className="shrink-0 rounded-full border border-card-border bg-background px-2.5 py-1 font-medium hover:text-foreground">
                Apply this order
              </button>
            </div>
          )}

          <ul className="space-y-1.5">
            {active.map((t) => (
              <li key={t.id} className="group flex items-center gap-2 rounded-[10px] border border-card-border bg-background px-2.5 py-2">
                <input type="checkbox" checked={false} onChange={() => completeTask(t)} className="shrink-0" />
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${PRIORITY_DOT[t.priority]}`} title={`${t.priority} priority`} />
                {editingId === t.id ? (
                  <input
                    autoFocus
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onBlur={saveEdit}
                    onKeyDown={(e) => e.key === "Enter" && saveEdit()}
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                  />
                ) : (
                  <button onClick={() => startEdit(t)} className="min-w-0 flex-1 truncate text-left text-sm text-text-body">
                    {t.title}
                  </button>
                )}
                {t.dueTime && <span className="shrink-0 text-[11px] text-text-muted">{t.dueTime}</span>}
                <div className="hidden shrink-0 items-center gap-1 group-hover:flex">
                  <button onClick={() => move(t.id, -1)} title="Move up" className="rounded p-1 text-text-muted hover:text-foreground">↑</button>
                  <button onClick={() => move(t.id, 1)} title="Move down" className="rounded p-1 text-text-muted hover:text-foreground">↓</button>
                  <button onClick={() => patchTask(t.id, { status: "postponed" })} title="Postpone" className="rounded p-1 text-text-muted hover:text-foreground">⏸</button>
                  {confirmDeleteId === t.id ? (
                    <button onClick={() => deleteTask(t.id)} className="rounded p-1 text-red-500" title="Confirm delete">✓</button>
                  ) : (
                    <button onClick={() => setConfirmDeleteId(t.id)} className="rounded p-1 text-text-muted hover:text-red-500" title="Delete">×</button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {postponed.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-text-muted">{postponed.length} postponed</summary>
              <ul className="mt-1.5 space-y-1">
                {postponed.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 rounded-[8px] bg-background px-2.5 py-1.5 text-xs text-text-muted">
                    <span className="truncate">{t.title}</span>
                    <button onClick={() => patchTask(t.id, { status: "todo" })} className="shrink-0 hover:text-foreground">Reactivate</button>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {completed.length > 0 && (
            <details open={completedOpen} onToggle={(e) => setCompletedOpen(e.currentTarget.open)} className="mt-2">
              <summary className="cursor-pointer text-xs text-text-muted">{completed.length} completed</summary>
              <ul className="mt-1.5 space-y-1">
                {completed.map((t) => (
                  <li key={t.id} className="group flex items-center gap-2 rounded-[8px] bg-background px-2.5 py-1.5 text-xs text-text-muted">
                    <input type="checkbox" checked readOnly onClick={() => patchTask(t.id, { status: "todo" })} />
                    <span className="min-w-0 flex-1 truncate line-through">{t.title}</span>
                    {confirmDeleteId === t.id ? (
                      <button onClick={() => deleteTask(t.id)} className="shrink-0 rounded p-1 text-red-500" title="Confirm permanent delete">✓</button>
                    ) : (
                      <button onClick={() => setConfirmDeleteId(t.id)} className="hidden shrink-0 rounded p-1 hover:text-red-500 group-hover:inline-flex" title="Remove permanently">×</button>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      {justCompleted && (
        <div className="mt-3 rounded-[10px] border border-card-border bg-pale-sage/60 px-3 py-2.5">
          <p className="text-sm text-text-body">
            Task completed! <span className="font-medium">&ldquo;{justCompleted.title}&rdquo;</span> — what&apos;s next?
          </p>
          {!confirmRemoveJustCompleted ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <button onClick={focusQuickAdd} className="rounded-full bg-dark-sage px-3 py-1 text-xs font-medium text-white">
                Add New Task
              </button>
              <button onClick={openCompletedHistory} className="rounded-full border border-card-border bg-background px-3 py-1 text-xs text-text-body hover:text-foreground">
                View Completed Tasks
              </button>
              <button onClick={() => setConfirmRemoveJustCompleted(true)} className="rounded-full border border-card-border bg-background px-3 py-1 text-xs text-text-secondary hover:text-red-500">
                Remove Task
              </button>
              <button onClick={() => setJustCompleted(null)} className="ml-auto text-xs text-text-muted hover:text-foreground">
                Dismiss
              </button>
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs text-text-secondary">Permanently delete this task? This can&apos;t be undone.</span>
              <button onClick={() => deleteTask(justCompleted.id)} className="rounded-full bg-red-500 px-3 py-1 text-xs font-medium text-white">
                Delete
              </button>
              <button onClick={() => setConfirmRemoveJustCompleted(false)} className="rounded-full border border-card-border px-3 py-1 text-xs text-text-secondary hover:text-foreground">
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex gap-2">
        <input
          ref={quickAddRef}
          value={quickAdd}
          onChange={(e) => setQuickAdd(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addTask()}
          placeholder="Add a task for today…"
          className="flex-1 rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-accent-sage"
        />
        <button
          onClick={addTask}
          disabled={adding || !quickAdd.trim()}
          className="rounded-lg border border-card-border px-3 py-1.5 text-sm text-text-body hover:text-foreground disabled:opacity-50"
        >
          Add
        </button>
      </div>
    </DashboardCard>
  );
}
