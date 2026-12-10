"use client";

import { useEffect, useState } from "react";
import ProjectDetail from "./projects/ProjectDetail";

type ProjectSummary = {
  id: number;
  name: string;
  category: string | null;
  status: string;
  progress: { completed: number; total: number; percent: number | null };
  blockedTaskCount: number;
  milestoneCount: number;
  completedMilestoneCount: number;
  daysSinceActivity: number;
  isStale: boolean;
};

const STATUS_FILTERS = ["all", "planning", "active", "paused", "completed", "archived"] as const;
const STATUS_LABEL: Record<string, string> = {
  planning: "Planning",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
  archived: "Archived",
};
const STATUS_COLOR: Record<string, string> = {
  planning: "bg-pale-lavender/50 text-deep-sage",
  active: "bg-light-sage text-deep-sage",
  paused: "bg-muted-gold text-foreground",
  completed: "bg-accent-sage/30 text-deep-sage",
  archived: "bg-background text-text-muted",
};

function ProgressBar({ percent }: { percent: number | null }) {
  if (percent === null) return <p className="text-[11px] text-text-muted">No tasks yet</p>;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-background">
        <div className="h-full rounded-full bg-gradient-to-r from-accent-sage to-accent-lavender" style={{ width: `${percent}%` }} />
      </div>
      <span className="shrink-0 text-[11px] text-text-muted">{percent}%</span>
    </div>
  );
}

export default function ProjectsPanel() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", category: "", technologies: "", objective: "", expectedOutcome: "", targetDate: "" });

  function load() {
    const qs = filter === "all" ? "" : `?status=${filter}`;
    fetch(`/api/projects${qs}`)
      .then((r) => r.json())
      .then((d) => setProjects(d.projects ?? []))
      .catch(() => setProjects([]));
  }

  useEffect(load, [filter]);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || creating) return;
    setCreating(true);
    try {
      await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          category: form.category.trim() || undefined,
          technologies: form.technologies.trim() || undefined,
          objective: form.objective.trim() || undefined,
          expectedOutcome: form.expectedOutcome.trim() || undefined,
          targetDate: form.targetDate || undefined,
        }),
      });
      setForm({ name: "", category: "", technologies: "", objective: "", expectedOutcome: "", targetDate: "" });
      setShowCreate(false);
      load();
    } finally {
      setCreating(false);
    }
  }

  if (selectedId !== null) {
    return <ProjectDetail projectId={selectedId} onBack={() => { setSelectedId(null); load(); }} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex gap-2 overflow-x-auto pb-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition-colors ${
                filter === f ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "text-muted hover:bg-card hover:text-foreground"
              }`}
            >
              {f === "all" ? "All" : STATUS_LABEL[f]}
            </button>
          ))}
        </nav>
        <button
          onClick={() => setShowCreate((s) => !s)}
          className="shrink-0 rounded-full border border-card-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-background"
        >
          {showCreate ? "Cancel" : "+ New Project"}
        </button>
      </div>

      {showCreate && (
        <form onSubmit={createProject} className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              placeholder="Project name *"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="rounded-lg border border-card-border bg-background px-3 py-2 text-sm sm:col-span-2"
              required
            />
            <input
              placeholder="Category (e.g. AI application)"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              className="rounded-lg border border-card-border bg-background px-3 py-2 text-sm"
            />
            <input
              placeholder="Technologies (comma-separated)"
              value={form.technologies}
              onChange={(e) => setForm((f) => ({ ...f, technologies: e.target.value }))}
              className="rounded-lg border border-card-border bg-background px-3 py-2 text-sm"
            />
            <textarea
              placeholder="Objective — what are you trying to achieve?"
              value={form.objective}
              onChange={(e) => setForm((f) => ({ ...f, objective: e.target.value }))}
              className="rounded-lg border border-card-border bg-background px-3 py-2 text-sm sm:col-span-2"
              rows={2}
            />
            <textarea
              placeholder="Expected outcome"
              value={form.expectedOutcome}
              onChange={(e) => setForm((f) => ({ ...f, expectedOutcome: e.target.value }))}
              className="rounded-lg border border-card-border bg-background px-3 py-2 text-sm sm:col-span-2"
              rows={2}
            />
            <input
              type="date"
              value={form.targetDate}
              onChange={(e) => setForm((f) => ({ ...f, targetDate: e.target.value }))}
              className="rounded-lg border border-card-border bg-background px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-text-muted">
              For a full milestone breakdown, tell AIRA in chat about your project idea — it will propose a plan and ask you to confirm before saving it.
            </p>
            <button type="submit" disabled={creating} className="shrink-0 rounded-lg bg-dark-sage px-4 py-2 text-xs font-medium text-white disabled:opacity-50">
              {creating ? "Creating…" : "Create Project"}
            </button>
          </div>
        </form>
      )}

      {projects === null ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading projects…</div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-center text-sm text-muted">
          {filter === "all"
            ? "No projects yet — create one above, or tell AIRA in chat what you want to build."
            : `No ${STATUS_LABEL[filter] ?? filter} projects.`}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelectedId(p.id)}
              className="flex flex-col gap-2 rounded-2xl border border-card-border bg-card p-4 text-left transition-colors hover:border-accent-sage"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-sm font-medium text-foreground">{p.name}</p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_COLOR[p.status] ?? ""}`}>{STATUS_LABEL[p.status] ?? p.status}</span>
              </div>
              {p.category && <p className="text-[11px] text-text-muted">{p.category}</p>}
              <ProgressBar percent={p.progress.percent} />
              <div className="flex flex-wrap gap-2 text-[11px] text-text-muted">
                <span>{p.completedMilestoneCount}/{p.milestoneCount} milestones</span>
                {p.blockedTaskCount > 0 && <span className="text-muted-purple">{p.blockedTaskCount} blocked</span>}
                {p.isStale && <span className="text-muted-gold">No activity in {p.daysSinceActivity}d</span>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
