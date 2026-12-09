"use client";

import { useEffect, useState } from "react";
import DashboardCard from "./DashboardCard";
import { localDateKey } from "@/lib/dateKey";

type OverdueTask = {
  id: number;
  title: string;
  category: string;
  priority: string;
  status: string;
  daysOverdue: number;
};

type Recommendation = {
  subjectName: string;
  chapterName: string;
  topicName: string | null;
  reason: string;
  urgency: "urgent" | "suggested";
  daysUntilExam: number | null;
};

type DayStat = { dateKey: string; label: string; completed: number; total: number };
type WeeklyProgress = {
  days: DayStat[];
  weekCompletionPct: number | null;
  previousWeekCompletionPct: number | null;
  changePct: number | null;
  pendingCount: number;
  subjects: { name: string; pct: number }[];
  subjectHistoryNote: string;
};

export default function PersonalInsightsCard() {
  const [overdue, setOverdue] = useState<OverdueTask[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [weekly, setWeekly] = useState<WeeklyProgress | null>(null);
  const [rescheduleFor, setRescheduleFor] = useState<number | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);

  function refresh() {
    fetch("/api/daily-tasks/overdue").then((r) => r.json()).then(setOverdue).catch(() => {});
    fetch("/api/study-recommendations").then((r) => r.json()).then(setRecommendations).catch(() => {});
    fetch("/api/progress/weekly").then((r) => r.json()).then(setWeekly).catch(() => {});
  }
  useEffect(refresh, []);

  async function patchTask(id: number, patch: Record<string, unknown>) {
    await fetch("/api/daily-tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    refresh();
  }

  async function removeTask(id: number) {
    await fetch(`/api/daily-tasks?id=${id}`, { method: "DELETE" });
    setConfirmRemoveId(null);
    refresh();
  }

  async function saveReschedule(id: number) {
    if (!rescheduleDate) return;
    await patchTask(id, { dateKey: rescheduleDate });
    setRescheduleFor(null);
  }

  return (
    <DashboardCard title="Personal Insights">
      <div className="space-y-5">
        {/* Overdue tasks */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Overdue Tasks</p>
          {overdue.length === 0 ? (
            <p className="mt-1.5 text-sm text-text-secondary">Nothing overdue — you&apos;re caught up.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {overdue.map((t) => (
                <li key={t.id} className="rounded-[10px] border border-card-border bg-background px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm text-text-body">{t.title}</span>
                    <span className="shrink-0 text-xs font-medium text-muted-purple">
                      {t.daysOverdue} day{t.daysOverdue === 1 ? "" : "s"} overdue
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <button onClick={() => patchTask(t.id, { dateKey: localDateKey() })} className="rounded-full border border-card-border px-2.5 py-1 text-xs hover:text-foreground">
                      Move to Today
                    </button>
                    <button
                      onClick={() => {
                        setRescheduleFor(rescheduleFor === t.id ? null : t.id);
                        setRescheduleDate(localDateKey());
                      }}
                      className="rounded-full border border-card-border px-2.5 py-1 text-xs hover:text-foreground"
                    >
                      Reschedule
                    </button>
                    <button onClick={() => patchTask(t.id, { status: "completed" })} className="rounded-full border border-card-border px-2.5 py-1 text-xs hover:text-foreground">
                      Complete
                    </button>
                    {confirmRemoveId === t.id ? (
                      <button onClick={() => removeTask(t.id)} className="rounded-full bg-red-500 px-2.5 py-1 text-xs font-medium text-white">
                        Confirm remove
                      </button>
                    ) : (
                      <button onClick={() => setConfirmRemoveId(t.id)} className="rounded-full border border-card-border px-2.5 py-1 text-xs text-text-secondary hover:text-red-500">
                        Remove
                      </button>
                    )}
                  </div>
                  {rescheduleFor === t.id && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        value={rescheduleDate}
                        min={localDateKey()}
                        onChange={(e) => setRescheduleDate(e.target.value)}
                        className="rounded-md border border-card-border bg-card px-2 py-1 text-xs"
                      />
                      <button onClick={() => saveReschedule(t.id)} className="rounded-full bg-dark-sage px-2.5 py-1 text-xs font-medium text-white">
                        Save
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Study recommendation */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Recommended Next</p>
          {recommendations.length === 0 ? (
            <p className="mt-1.5 text-sm text-text-secondary">Not enough academic data yet for a recommendation.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {recommendations.map((r, i) => (
                <li key={i} className="rounded-[10px] bg-pale-lavender/50 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-foreground">
                      {r.subjectName}
                      {r.chapterName ? ` — ${r.chapterName}` : ""}
                      {r.topicName ? ` (${r.topicName})` : ""}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        r.urgency === "urgent" ? "bg-muted-gold text-foreground" : "bg-light-sage text-deep-sage"
                      }`}
                    >
                      {r.urgency === "urgent" ? "Urgent" : "Suggested"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-text-secondary">{r.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Weekly productivity */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Weekly Productivity</p>
          {!weekly || weekly.weekCompletionPct === null ? (
            <p className="mt-1.5 text-sm text-text-secondary">No tasks recorded this week yet.</p>
          ) : (
            <div className="mt-2 space-y-2">
              <div className="flex items-end gap-1.5">
                {weekly.days.map((d) => (
                  <div key={d.dateKey} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-12 w-full items-end overflow-hidden rounded bg-light-sage">
                      <div
                        className="w-full rounded-t bg-accent-sage"
                        style={{ height: d.total ? `${Math.round((d.completed / d.total) * 100)}%` : "2%" }}
                        title={`${d.completed}/${d.total} completed`}
                      />
                    </div>
                    <span className="text-[10px] text-text-muted">{d.label}</span>
                  </div>
                ))}
              </div>
              <p className="text-sm text-text-body">
                {weekly.weekCompletionPct}% completed this week
                {weekly.changePct !== null && (
                  <span className={weekly.changePct >= 0 ? "text-deep-sage" : "text-muted-purple"}>
                    {" "}
                    ({weekly.changePct >= 0 ? "+" : ""}
                    {weekly.changePct}% vs last week)
                  </span>
                )}
                {weekly.changePct === null && weekly.previousWeekCompletionPct === null && (
                  <span className="text-text-muted"> (no data from last week to compare)</span>
                )}
              </p>
              <p className="text-xs text-text-muted">{weekly.pendingCount} task(s) still pending this week.</p>
            </div>
          )}
        </div>
      </div>
    </DashboardCard>
  );
}
