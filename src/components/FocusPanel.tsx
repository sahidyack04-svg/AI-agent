"use client";

import { useEffect, useState } from "react";

type ActiveSession = { id: number; plannedMinutes: number; startedAt: string; taskId: number | null; projectTaskId: number | null };
type HistorySession = { id: number; plannedMinutes: number; actualMinutes: number | null; status: string; startedAt: string; distractionNotes: string | null; task: { title: string } | null; projectTask: { title: string } | null };
type Progress = { todayMinutes: number; todaySessionCount: number; weekMinutes: number; weekSessionCount: number; averageSessionMinutes: number | null };
type Task = { id: number; title: string; status: string };

const DURATIONS = [25, 50, 90];

export default function FocusPanel() {
  const [active, setActive] = useState<ActiveSession | null>(null);
  const [history, setHistory] = useState<HistorySession[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [plannedMinutes, setPlannedMinutes] = useState(25);
  const [taskId, setTaskId] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [distractionNotes, setDistractionNotes] = useState("");
  const [starting, setStarting] = useState(false);

  function load() {
    fetch("/api/focus-sessions/active").then((r) => r.json()).then((d) => setActive(d.session ?? null)).catch(() => {});
    fetch("/api/focus-sessions").then((r) => r.json()).then((d) => setHistory(d.sessions ?? [])).catch(() => {});
    fetch("/api/focus-sessions/progress").then((r) => r.json()).then(setProgress).catch(() => {});
    fetch("/api/daily-tasks").then((r) => r.json()).then((d: Task[]) => setTasks(d.filter((t) => t.status === "todo" || t.status === "in_progress"))).catch(() => {});
  }
  useEffect(load, []);

  useEffect(() => {
    if (!active) return;
    const started = new Date(active.startedAt).getTime();
    const tick = () => setElapsedSeconds(Math.max(0, Math.round((Date.now() - started) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [active]);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    if (starting) return;
    setStarting(true);
    try {
      await fetch("/api/focus-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plannedMinutes, taskId: taskId ? Number(taskId) : undefined }),
      });
      load();
    } finally {
      setStarting(false);
    }
  }

  async function end(status: "completed" | "stopped") {
    if (!active) return;
    await fetch(`/api/focus-sessions/${active.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, distractionNotes: distractionNotes.trim() || undefined }),
    });
    setDistractionNotes("");
    load();
  }

  const plannedSeconds = (active?.plannedMinutes ?? 0) * 60;
  const pct = active ? Math.min(100, Math.round((elapsedSeconds / plannedSeconds) * 100)) : 0;

  return (
    <div className="space-y-5">
      {progress && (
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-card-border bg-card p-4 text-center">
            <p className="text-2xl font-semibold text-foreground">{progress.todayMinutes}</p>
            <p className="text-xs text-text-muted">Minutes today</p>
          </div>
          <div className="rounded-2xl border border-card-border bg-card p-4 text-center">
            <p className="text-2xl font-semibold text-foreground">{progress.weekMinutes}</p>
            <p className="text-xs text-text-muted">Minutes this week</p>
          </div>
          <div className="rounded-2xl border border-card-border bg-card p-4 text-center">
            <p className="text-2xl font-semibold text-foreground">{progress.averageSessionMinutes ?? "—"}</p>
            <p className="text-xs text-text-muted">Avg. session (min)</p>
          </div>
        </div>
      )}

      {active ? (
        <div className="space-y-4 rounded-2xl border border-card-border bg-card p-6 text-center">
          <p className="text-5xl font-semibold text-foreground">
            {String(Math.floor(elapsedSeconds / 60)).padStart(2, "0")}:{String(elapsedSeconds % 60).padStart(2, "0")}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-background">
            <div className="h-full rounded-full bg-gradient-to-r from-accent-sage to-accent-lavender" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-text-muted">Planned {active.plannedMinutes} minutes — no pressure if it runs long or short.</p>
          <input
            placeholder="Anything distracting you? (optional)"
            value={distractionNotes}
            onChange={(e) => setDistractionNotes(e.target.value)}
            className="w-full rounded-lg border border-card-border bg-background px-3 py-2 text-sm"
          />
          <div className="flex justify-center gap-3">
            <button onClick={() => end("completed")} className="rounded-full bg-dark-sage px-5 py-2 text-sm font-medium text-white">
              Finish
            </button>
            <button onClick={() => end("stopped")} className="rounded-full border border-card-border px-5 py-2 text-sm hover:bg-background">
              Stop early — that&apos;s fine
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={start} className="space-y-3 rounded-2xl border border-card-border bg-card p-6">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {DURATIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setPlannedMinutes(d)}
                className={`rounded-full px-4 py-2 text-sm transition-colors ${plannedMinutes === d ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "border border-card-border text-muted hover:text-foreground"}`}
              >
                {d} min
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={240}
              value={plannedMinutes}
              onChange={(e) => setPlannedMinutes(Number(e.target.value))}
              className="w-20 rounded-full border border-card-border bg-background px-3 py-2 text-center text-sm"
            />
          </div>
          <select value={taskId} onChange={(e) => setTaskId(e.target.value)} className="w-full rounded-lg border border-card-border bg-background px-3 py-2 text-sm">
            <option value="">No linked task</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>{t.title}</option>
            ))}
          </select>
          <button type="submit" disabled={starting} className="w-full rounded-full bg-dark-sage px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50">
            {starting ? "Starting…" : "Start Focus Session"}
          </button>
        </form>
      )}

      <div className="rounded-2xl border border-card-border bg-card p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Session History</p>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-text-muted">No sessions yet.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {history.map((s) => (
              <li key={s.id} className="flex items-center justify-between text-sm text-text-body">
                <span>
                  {s.task?.title ?? s.projectTask?.title ?? "Unlinked session"}
                  {s.status === "stopped" && <span className="text-text-muted"> (stopped early)</span>}
                </span>
                <span className="text-text-muted">{s.actualMinutes ?? 0} min</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
