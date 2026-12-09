"use client";

import { useEffect, useState } from "react";

type PlanItem = {
  id: number;
  subject: { name: string };
  chapter: { name: string } | null;
  topic: { name: string } | null;
  learningObjective: string | null;
  recommendedActivity: string;
  estimatedMinutes: number;
  priority: "high" | "medium" | "low";
  scheduledDate: string;
  status: "pending" | "completed" | "skipped";
};

// Slicing the ISO string directly shows the wrong calendar day for any timezone ahead
// of UTC (local midnight serializes to the previous UTC day) — build the date input
// value from local getFullYear/getMonth/getDate instead.
function toLocalDateInputValue(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const PRIORITY_STYLE: Record<string, string> = {
  high: "bg-red-500/10 text-red-500",
  medium: "bg-accent-sage/10 text-accent-sage",
  low: "bg-background text-muted",
};

function ItemCard({ item, onChanged }: { item: PlanItem; onChanged: () => void }) {
  async function patch(patch: Record<string, unknown>) {
    await fetch(`/api/study-plan/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    onChanged();
  }
  async function remove() {
    await fetch(`/api/study-plan/${item.id}`, { method: "DELETE" });
    onChanged();
  }

  return (
    <div className={`rounded-lg border border-card-border bg-background p-3 ${item.status !== "pending" ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium">
            {item.subject.name} — {item.topic?.name ?? item.chapter?.name ?? "General"}
          </p>
          {item.learningObjective && <p className="text-xs text-muted">{item.learningObjective}</p>}
          <p className="mt-1 text-xs">{item.recommendedActivity}</p>
          <p className="mt-1 text-[11px] text-muted">{item.estimatedMinutes} min</p>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${PRIORITY_STYLE[item.priority]}`}>{item.priority}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs text-muted">
          <input type="checkbox" checked={item.status === "completed"} onChange={(e) => patch({ status: e.target.checked ? "completed" : "pending" })} />
          Completed
        </label>
        {item.status === "pending" && (
          <button onClick={() => patch({ status: "skipped" })} className="text-xs text-muted hover:text-foreground">
            Skip
          </button>
        )}
        <input
          type="date"
          defaultValue={toLocalDateInputValue(item.scheduledDate)}
          onChange={(e) => e.target.value && patch({ scheduledDate: e.target.value })}
          className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
        />
        <button onClick={remove} className="ml-auto text-xs text-muted hover:text-foreground">
          Remove
        </button>
      </div>
    </div>
  );
}

export default function ImprovementPlanTab() {
  const [view, setView] = useState<"daily" | "weekly">("weekly");
  const [items, setItems] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [hasSyllabus, setHasSyllabus] = useState(true);

  function load() {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + (view === "daily" ? 1 : 7));

    Promise.all([
      fetch(`/api/study-plan?from=${from.toISOString()}&to=${to.toISOString()}`).then((r) => r.json()),
      fetch("/api/subjects").then((r) => r.json()),
    ])
      .then(([planItems, subjects]) => {
        setItems(planItems);
        setHasSyllabus(subjects.some((s: { chapters: unknown[] }) => s.chapters.length > 0));
      })
      .finally(() => setLoading(false));
  }
  useEffect(load, [view]);

  async function generate() {
    setGenerating(true);
    try {
      await fetch("/api/study-plan/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rangeDays: 7 }),
      });
      load();
    } finally {
      setGenerating(false);
    }
  }

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading improvement plan…</div>;

  if (!hasSyllabus) {
    return (
      <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">
        Add your syllabus first (My Syllabus tab) — AIRA needs real chapters and topics to build a plan around, not a generic one.
      </div>
    );
  }

  const byDate = new Map<string, PlanItem[]>();
  for (const item of items) {
    const key = new Date(item.scheduledDate).toDateString();
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key)!.push(item);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-card-border bg-card p-5">
        <div>
          <h2 className="text-sm font-medium">Improvement Plan</h2>
          <p className="text-xs text-muted">
            Built from your real weak topics, upcoming exam dates, and syllabus progress — not a generic study schedule.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-card-border p-0.5 text-xs">
            <button
              onClick={() => setView("daily")}
              className={`rounded-md px-2 py-1 ${view === "daily" ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "text-muted"}`}
            >
              Daily
            </button>
            <button
              onClick={() => setView("weekly")}
              className={`rounded-md px-2 py-1 ${view === "weekly" ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "text-muted"}`}
            >
              Weekly
            </button>
          </div>
          <button
            onClick={generate}
            disabled={generating}
            className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
          >
            {generating ? "Generating…" : "Generate this week's plan"}
          </button>
        </div>
      </div>

      {byDate.size === 0 ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">
          No plan generated for this period yet — click &quot;Generate this week&apos;s plan&quot; above.
        </div>
      ) : (
        [...byDate.entries()].map(([date, dayItems]) => (
          <div key={date} className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
            <h3 className="text-sm font-medium">{date}</h3>
            <div className="space-y-2">
              {dayItems.map((item) => (
                <ItemCard key={item.id} item={item} onChanged={load} />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
