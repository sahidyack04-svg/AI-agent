"use client";

import { useEffect, useState } from "react";
import DashboardCard from "./DashboardCard";

type Milestone = { id: number; title: string; status: "pending" | "completed"; targetDate: string | null; progress: { completed: number; total: number; percent: number | null } };
type Goal = {
  id: number;
  title: string;
  description: string | null;
  category: string;
  priority: string;
  status: string;
  targetDate: string | null;
  progress: { completed: number; total: number; percent: number | null };
  milestones: Milestone[];
  linkedTasks: { id: number; title: string; status: string }[];
};

const CATEGORIES = ["academic", "skill", "project", "personal", "other"] as const;

function ProgressBar({ percent }: { percent: number | null }) {
  if (percent === null) {
    return <p className="text-[11px] text-muted">No linked tasks yet — progress isn&apos;t tracked until tasks are linked to this goal.</p>;
  }
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-background">
        <div className="h-full rounded-full bg-gradient-to-r from-accent-sage to-accent-lavender" style={{ width: `${percent}%` }} />
      </div>
      <span className="shrink-0 text-[11px] text-muted">{percent}%</span>
    </div>
  );
}

export default function GoalsPanel() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [showCompleted, setShowCompleted] = useState(false);
  const [completedGoals, setCompletedGoals] = useState<Goal[]>([]);
  const [form, setForm] = useState({ title: "", category: "other" as (typeof CATEGORIES)[number], targetDate: "" });
  const [adding, setAdding] = useState(false);

  function load() {
    fetch("/api/goals?status=active").then((r) => r.json()).then((d) => setGoals(d.goals ?? [])).catch(() => {});
  }
  useEffect(load, []);

  function loadCompleted() {
    fetch("/api/goals?status=completed").then((r) => r.json()).then((d) => setCompletedGoals(d.goals ?? [])).catch(() => {});
  }

  async function addGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || adding) return;
    setAdding(true);
    try {
      await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: form.title.trim(), category: form.category, targetDate: form.targetDate || undefined }),
      });
      setForm({ title: "", category: "other", targetDate: "" });
      load();
    } finally {
      setAdding(false);
    }
  }

  async function toggleMilestone(goalId: number, milestoneId: number, currentStatus: string) {
    await fetch(`/api/goals/${goalId}/milestones`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ milestoneId, status: currentStatus === "completed" ? "pending" : "completed" }),
    });
    load();
  }

  return (
    <DashboardCard
      title="Goals"
      action={
        <button
          onClick={() => {
            setShowCompleted((s) => !s);
            if (!showCompleted) loadCompleted();
          }}
          className="text-xs font-medium text-deep-sage hover:underline"
        >
          {showCompleted ? "Hide completed" : "View completed"}
        </button>
      }
    >
      {goals.length === 0 ? (
        <p className="text-sm text-muted">No active goals yet — add one below, or tell AIRA in chat what you want to achieve.</p>
      ) : (
        <ul className="space-y-3">
          {goals.map((g) => (
            <li key={g.id} className="rounded-lg border border-card-border bg-background/50 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{g.title}</p>
                  <p className="text-[11px] text-muted">
                    {g.category}
                    {g.targetDate ? ` · target ${g.targetDate.slice(0, 10)}` : ""} · {g.priority} priority
                  </p>
                </div>
              </div>
              <div className="mt-2">
                <ProgressBar percent={g.progress.percent} />
              </div>
              {g.milestones.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {g.milestones.map((m) => (
                    <li key={m.id} className="flex items-center gap-2 text-xs">
                      <button
                        onClick={() => toggleMilestone(g.id, m.id, m.status)}
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          m.status === "completed" ? "border-accent-sage bg-accent-sage text-white" : "border-card-border"
                        }`}
                      >
                        {m.status === "completed" ? "✓" : ""}
                      </button>
                      <span className={m.status === "completed" ? "text-muted line-through" : ""}>{m.title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      {showCompleted && (
        <div className="mt-3 border-t border-card-border pt-3">
          <p className="mb-2 text-xs font-medium text-muted">Completed goals</p>
          {completedGoals.length === 0 ? (
            <p className="text-xs text-muted">None yet.</p>
          ) : (
            <ul className="space-y-1">
              {completedGoals.map((g) => (
                <li key={g.id} className="text-xs text-muted">
                  {g.title} <span className="text-[10px]">({g.progress.percent ?? 0}% of linked tasks done)</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form onSubmit={addGoal} className="mt-3 flex flex-wrap gap-2 border-t border-card-border pt-3">
        <input
          placeholder="New goal (e.g. Finish chemistry syllabus)"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          className="flex-1 min-w-[10rem] rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
        />
        <select
          value={form.category}
          onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as (typeof CATEGORIES)[number] }))}
          className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <input
          type="date"
          value={form.targetDate}
          onChange={(e) => setForm((f) => ({ ...f, targetDate: e.target.value }))}
          className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
        />
        <button type="submit" disabled={adding} className="rounded-lg border border-card-border px-3 py-1 text-xs hover:bg-background disabled:opacity-50">
          {adding ? "Adding…" : "Add"}
        </button>
      </form>
      <p className="mt-2 text-[10px] text-muted">
        For a full milestone breakdown, tell AIRA in chat what you want to achieve — it will propose a plan and ask you to confirm before saving it.
      </p>
    </DashboardCard>
  );
}
