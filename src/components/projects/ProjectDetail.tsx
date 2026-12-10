"use client";

import { useEffect, useState } from "react";

type Task = { id: number; title: string; description: string | null; status: string; priority: string; blockedReason?: string | null };
type Milestone = { id: number; title: string; status: string; targetDate: string | null; taskCount: number; progress?: { completed: number; total: number; percent: number | null } };
type Note = { id: number; kind: string; title: string; content: string };
type ProjectFull = {
  id: number;
  name: string;
  description: string | null;
  category: string | null;
  technologies: string | null;
  objective: string | null;
  expectedOutcome: string | null;
  status: string;
  progress: { completed: number; total: number; percent: number | null };
  milestones: Milestone[];
  unassignedTasks: Task[];
  notes: Note[];
};

type ReportData = {
  project: { id: number; name: string; status: string; progress: { completed: number; total: number; percent: number | null } };
  milestones: { id: number; title: string; status: string; targetDate: string | null; progress: { completed: number; total: number; percent: number | null } }[];
  blockedTasks: { id: number; title: string; projectName: string; reason: string }[];
  notesByKind: Record<string, Note[]>;
  recentChanges: { kind: string; title: string; status: string; updatedAt: string }[];
  recommendations: { taskId: number; taskTitle: string; milestoneTitle: string | null; reason: string }[];
};

type GraphEdge = {
  id: number;
  source: { type: string; id: number; label: string };
  target: { type: string; id: number; label: string };
  reason: string | null;
  status: string;
};

const TABS = ["overview", "milestones", "tasks", "notes", "connections", "report"] as const;
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  overview: "Overview",
  milestones: "Milestones",
  tasks: "Tasks",
  notes: "Notes",
  connections: "Connections",
  report: "Report",
};
const STATUS_OPTIONS = ["planning", "active", "paused", "completed", "archived"] as const;
const NOTE_KINDS = ["decision", "architecture", "issue", "general"] as const;

export default function ProjectDetail({ projectId, onBack }: { projectId: number; onBack: () => void }) {
  const [project, setProject] = useState<ProjectFull | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("overview");
  const [report, setReport] = useState<ReportData | null>(null);
  const [edges, setEdges] = useState<GraphEdge[] | null>(null);

  function load() {
    fetch(`/api/projects/${projectId}`).then((r) => r.json()).then((d) => setProject(d.project ?? null)).catch(() => {});
  }
  useEffect(load, [projectId]);

  useEffect(() => {
    if (tab === "report" && !report) {
      fetch(`/api/projects/${projectId}/report`).then((r) => r.json()).then((d) => setReport(d.report ?? null)).catch(() => {});
    }
    if (tab === "connections" && !edges) {
      fetch(`/api/intelligence-graph?entityType=project&entityId=${projectId}`).then((r) => r.json()).then((d) => setEdges(d.edges ?? [])).catch(() => setEdges([]));
    }
  }, [tab, projectId, report, edges]);

  async function changeStatus(status: string) {
    await fetch(`/api/projects/${projectId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    load();
  }

  if (!project) {
    return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading project…</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button onClick={onBack} className="text-xs font-medium text-deep-sage hover:underline">
            ← All projects
          </button>
          <h2 className="mt-1 font-serif text-xl italic text-foreground">{project.name}</h2>
          {project.category && <p className="text-xs text-text-muted">{project.category}</p>}
        </div>
        <select
          value={project.status}
          onChange={(e) => changeStatus(e.target.value)}
          className="rounded-lg border border-card-border bg-card px-3 py-1.5 text-xs"
        >
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <nav className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition-colors ${
              tab === t ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "text-muted hover:bg-card hover:text-foreground"
            }`}
          >
            {TAB_LABEL[t]}
          </button>
        ))}
      </nav>

      {tab === "overview" && <OverviewTab project={project} />}
      {tab === "milestones" && <MilestonesTab project={project} onChange={load} />}
      {tab === "tasks" && <TasksTab project={project} onChange={load} />}
      {tab === "notes" && <NotesTab project={project} onChange={load} />}
      {tab === "connections" && <ConnectionsTab edges={edges} />}
      {tab === "report" && <ReportTab report={report} />}
    </div>
  );
}

function OverviewTab({ project }: { project: ProjectFull }) {
  const pct = project.progress.percent;
  return (
    <div className="space-y-4 rounded-2xl border border-card-border bg-card p-5">
      {pct === null ? (
        <p className="text-sm text-text-muted">No tasks yet — add tasks below or ask AIRA to break this project into milestones.</p>
      ) : (
        <div className="flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-background">
            <div className="h-full rounded-full bg-gradient-to-r from-accent-sage to-accent-lavender" style={{ width: `${pct}%` }} />
          </div>
          <span className="shrink-0 text-sm text-text-body">{pct}% complete</span>
        </div>
      )}
      {project.technologies && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Technologies</p>
          <p className="mt-1 text-sm text-text-body">{project.technologies}</p>
        </div>
      )}
      {project.objective && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Objective</p>
          <p className="mt-1 text-sm text-text-body">{project.objective}</p>
        </div>
      )}
      {project.expectedOutcome && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Expected Outcome</p>
          <p className="mt-1 text-sm text-text-body">{project.expectedOutcome}</p>
        </div>
      )}
      {project.description && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Description</p>
          <p className="mt-1 text-sm text-text-body">{project.description}</p>
        </div>
      )}
      {!project.technologies && !project.objective && !project.expectedOutcome && !project.description && (
        <p className="text-sm text-text-muted">No details added yet — edit this project to add an objective, technologies, or expected outcome.</p>
      )}
    </div>
  );
}

function MilestonesTab({ project, onChange }: { project: ProjectFull; onChange: () => void }) {
  const [form, setForm] = useState({ title: "", targetDate: "" });
  const [adding, setAdding] = useState(false);

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || adding) return;
    setAdding(true);
    try {
      await fetch(`/api/projects/${project.id}/milestones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: form.title.trim(), targetDate: form.targetDate || undefined }),
      });
      setForm({ title: "", targetDate: "" });
      onChange();
    } finally {
      setAdding(false);
    }
  }

  async function toggleMilestone(milestoneId: number, currentStatus: string) {
    await fetch(`/api/projects/${project.id}/milestones`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ milestoneId, status: currentStatus === "completed" ? "pending" : "completed" }),
    });
    onChange();
  }

  return (
    <div className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
      {project.milestones.length === 0 ? (
        <p className="text-sm text-text-muted">No milestones yet.</p>
      ) : (
        <ul className="space-y-2">
          {project.milestones.map((m) => (
            <li key={m.id} className="rounded-lg border border-card-border bg-background/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleMilestone(m.id, m.status)}
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      m.status === "completed" ? "border-accent-sage bg-accent-sage text-white" : "border-card-border"
                    }`}
                  >
                    {m.status === "completed" ? "✓" : ""}
                  </button>
                  <span className={`text-sm ${m.status === "completed" ? "text-muted line-through" : "text-foreground"}`}>{m.title}</span>
                </div>
                <span className="text-[11px] text-text-muted">
                  {m.taskCount} task{m.taskCount === 1 ? "" : "s"}
                  {m.targetDate ? ` · ${m.targetDate}` : ""}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={addMilestone} className="flex flex-wrap gap-2 border-t border-card-border pt-3">
        <input
          placeholder="New milestone"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          className="flex-1 min-w-[10rem] rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
        />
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
    </div>
  );
}

function TasksTab({ project, onChange }: { project: ProjectFull; onChange: () => void }) {
  const [form, setForm] = useState({ title: "", milestoneId: "" });
  const [adding, setAdding] = useState(false);

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || adding) return;
    setAdding(true);
    try {
      await fetch(`/api/projects/${project.id}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: form.title.trim(), milestoneId: form.milestoneId ? Number(form.milestoneId) : undefined }),
      });
      setForm({ title: "", milestoneId: "" });
      onChange();
    } finally {
      setAdding(false);
    }
  }

  async function cycleStatus(taskId: number, currentStatus: string) {
    const next = currentStatus === "todo" ? "in_progress" : currentStatus === "in_progress" ? "completed" : "todo";
    await fetch(`/api/projects/${project.id}/tasks`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId, status: next }),
    });
    onChange();
  }

  const allTasks = [...project.unassignedTasks.map((t) => ({ ...t, milestoneTitle: null as string | null }))];

  return (
    <div className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
      {allTasks.length === 0 ? (
        <p className="text-sm text-text-muted">No unassigned tasks. Tasks tied to a milestone appear there.</p>
      ) : (
        <ul className="space-y-2">
          {allTasks.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 rounded-lg border border-card-border bg-background/50 p-3">
              <button onClick={() => cycleStatus(t.id, t.status)} className="flex items-center gap-2 text-left">
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                    t.status === "completed" ? "border-accent-sage bg-accent-sage text-white" : t.status === "blocked" ? "border-muted-purple" : "border-card-border"
                  }`}
                >
                  {t.status === "completed" ? "✓" : ""}
                </span>
                <span className={`text-sm ${t.status === "completed" ? "text-muted line-through" : "text-foreground"}`}>{t.title}</span>
              </button>
              <span className="shrink-0 text-[11px] text-text-muted">{t.status.replace("_", " ")}</span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={addTask} className="flex flex-wrap gap-2 border-t border-card-border pt-3">
        <input
          placeholder="New task"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          className="flex-1 min-w-[10rem] rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
        />
        <select
          value={form.milestoneId}
          onChange={(e) => setForm((f) => ({ ...f, milestoneId: e.target.value }))}
          className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
        >
          <option value="">No milestone</option>
          {project.milestones.map((m) => (
            <option key={m.id} value={m.id}>{m.title}</option>
          ))}
        </select>
        <button type="submit" disabled={adding} className="rounded-lg border border-card-border px-3 py-1 text-xs hover:bg-background disabled:opacity-50">
          {adding ? "Adding…" : "Add"}
        </button>
      </form>
    </div>
  );
}

function NotesTab({ project, onChange }: { project: ProjectFull; onChange: () => void }) {
  const [form, setForm] = useState({ kind: "general", title: "", content: "" });
  const [adding, setAdding] = useState(false);

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim() || adding) return;
    setAdding(true);
    try {
      await fetch(`/api/projects/${project.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      setForm({ kind: "general", title: "", content: "" });
      onChange();
    } finally {
      setAdding(false);
    }
  }

  async function removeNote(noteId: number) {
    await fetch(`/api/projects/${project.id}/notes?noteId=${noteId}`, { method: "DELETE" });
    onChange();
  }

  return (
    <div className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
      {project.notes.length === 0 ? (
        <p className="text-sm text-text-muted">No notes yet — record decisions, architecture notes, or known issues as you go.</p>
      ) : (
        <ul className="space-y-2">
          {project.notes.map((n) => (
            <li key={n.id} className="rounded-lg border border-card-border bg-background/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-pale-lavender/50 px-2 py-0.5 text-[10px] font-medium text-deep-sage">{n.kind}</span>
                <button onClick={() => removeNote(n.id)} className="text-[11px] text-text-muted hover:text-red-500">Remove</button>
              </div>
              <p className="mt-1 text-sm font-medium text-foreground">{n.title}</p>
              <p className="mt-0.5 text-xs text-text-secondary whitespace-pre-wrap">{n.content}</p>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={addNote} className="space-y-2 border-t border-card-border pt-3">
        <div className="flex flex-wrap gap-2">
          <select
            value={form.kind}
            onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          >
            {NOTE_KINDS.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
          <input
            placeholder="Title"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            className="flex-1 min-w-[10rem] rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          />
        </div>
        <textarea
          placeholder="What happened / what was decided?"
          value={form.content}
          onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
          className="w-full rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          rows={2}
        />
        <button type="submit" disabled={adding} className="rounded-lg border border-card-border px-3 py-1 text-xs hover:bg-background disabled:opacity-50">
          {adding ? "Saving…" : "Add Note"}
        </button>
      </form>
    </div>
  );
}

function ConnectionsTab({ edges }: { edges: GraphEdge[] | null }) {
  if (edges === null) return <div className="rounded-2xl border border-card-border bg-card p-5 text-sm text-muted">Loading connections…</div>;
  if (edges.length === 0) {
    return <div className="rounded-2xl border border-card-border bg-card p-5 text-sm text-text-muted">No known connections yet — AIRA looks for real mentions of this project in your goals and memories.</div>;
  }
  return (
    <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
      {edges.map((e) => (
        <div key={e.id} className="rounded-lg border border-card-border bg-background/50 p-3">
          <p className="text-sm text-text-body">
            <span className="font-medium text-foreground">{e.source.label}</span>
            <span className="mx-1.5 text-text-muted">↔</span>
            <span className="font-medium text-foreground">{e.target.label}</span>
          </p>
          {e.reason && <p className="mt-0.5 text-xs text-text-secondary">{e.reason}</p>}
        </div>
      ))}
    </div>
  );
}

function ReportTab({ report }: { report: ReportData | null }) {
  if (!report) return <div className="rounded-2xl border border-card-border bg-card p-5 text-sm text-muted">Building report…</div>;
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-card-border bg-card p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Progress</p>
        <p className="mt-1 text-sm text-text-body">
          {report.project.progress.percent === null ? "No tasks tracked yet." : `${report.project.progress.completed}/${report.project.progress.total} tasks complete (${report.project.progress.percent}%).`}
        </p>
      </div>

      <div className="rounded-2xl border border-card-border bg-card p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Milestones</p>
        {report.milestones.length === 0 ? (
          <p className="mt-1 text-sm text-text-muted">None yet.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {report.milestones.map((m) => (
              <li key={m.id} className="text-sm text-text-body">
                {m.status === "completed" ? "✓ " : "— "}
                {m.title} {m.progress.percent !== null && <span className="text-text-muted">({m.progress.percent}%)</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-2xl border border-card-border bg-card p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Current Blockers</p>
        {report.blockedTasks.length === 0 ? (
          <p className="mt-1 text-sm text-text-muted">Nothing blocked right now.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {report.blockedTasks.map((b) => (
              <li key={b.id} className="text-sm text-text-body">
                {b.title} — <span className="text-text-muted">{b.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-2xl border border-card-border bg-card p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Suggested Next Steps</p>
        {report.recommendations.length === 0 ? (
          <p className="mt-1 text-sm text-text-muted">Nothing actionable right now — add tasks or unblock existing ones.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {report.recommendations.map((r) => (
              <li key={r.taskId} className="text-sm text-text-body">
                {r.taskTitle} — <span className="text-text-muted">{r.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-2xl border border-card-border bg-card p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Recent Changes</p>
        {report.recentChanges.length === 0 ? (
          <p className="mt-1 text-sm text-text-muted">No activity recorded yet.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {report.recentChanges.map((c, i) => (
              <li key={i} className="text-sm text-text-body">
                [{c.kind}] {c.title} <span className="text-text-muted">({c.status})</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
