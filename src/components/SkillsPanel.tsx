"use client";

import { useEffect, useState } from "react";

type SkillSummary = { id: number; name: string; category: string | null; status: string; targetLevel: string | null; activityCount: number; totalMinutes: number; resourceCount: number; lastActivityAt: string | null };
type Activity = { id: number; title: string; kind: string; minutes: number | null; notes: string | null; completedAt: string };
type Resource = { id: number; title: string; url: string | null; notes: string | null };
type SkillFull = { id: number; name: string; category: string | null; status: string; targetLevel: string | null; activities: Activity[]; resources: Resource[] };

const STATUS_LABEL: Record<string, string> = { active: "Active", paused: "Paused", achieved_milestone: "Milestone achieved" };

function SkillDetail({ skillId, onBack }: { skillId: number; onBack: () => void }) {
  const [skill, setSkill] = useState<SkillFull | null>(null);
  const [activityForm, setActivityForm] = useState({ title: "", minutes: "" });
  const [resourceForm, setResourceForm] = useState({ title: "", url: "" });

  function load() {
    fetch(`/api/skills/${skillId}`).then((r) => r.json()).then((d) => setSkill(d.skill ?? null)).catch(() => {});
  }
  useEffect(load, [skillId]);

  async function addActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!activityForm.title.trim()) return;
    await fetch(`/api/skills/${skillId}/activities`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: activityForm.title.trim(), minutes: activityForm.minutes ? Number(activityForm.minutes) : undefined }),
    });
    setActivityForm({ title: "", minutes: "" });
    load();
  }

  async function addResource(e: React.FormEvent) {
    e.preventDefault();
    if (!resourceForm.title.trim()) return;
    await fetch(`/api/skills/${skillId}/resources`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: resourceForm.title.trim(), url: resourceForm.url.trim() || undefined }),
    });
    setResourceForm({ title: "", url: "" });
    load();
  }

  async function setStatus(status: string) {
    await fetch(`/api/skills/${skillId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    load();
  }

  if (!skill) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading skill…</div>;

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-xs font-medium text-deep-sage hover:underline">← All skills</button>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-serif text-xl italic text-foreground">{skill.name}</h2>
          {skill.targetLevel && <p className="text-xs text-text-muted">Goal: {skill.targetLevel}</p>}
        </div>
        <select value={skill.status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-card-border bg-card px-3 py-1.5 text-xs">
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>

      <div className="rounded-2xl border border-card-border bg-card p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Activities</p>
        {skill.activities.length === 0 ? (
          <p className="mt-1 text-sm text-text-muted">No activities logged yet.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {skill.activities.map((a) => (
              <li key={a.id} className="text-sm text-text-body">
                {a.title} {a.minutes ? <span className="text-text-muted">({a.minutes} min)</span> : null}
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addActivity} className="mt-3 flex gap-2 border-t border-card-border pt-3">
          <input placeholder="What did you do?" value={activityForm.title} onChange={(e) => setActivityForm((f) => ({ ...f, title: e.target.value }))} className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1 text-xs" />
          <input placeholder="Minutes" type="number" value={activityForm.minutes} onChange={(e) => setActivityForm((f) => ({ ...f, minutes: e.target.value }))} className="w-20 rounded-lg border border-card-border bg-background px-2 py-1 text-xs" />
          <button type="submit" className="rounded-lg border border-card-border px-3 py-1 text-xs hover:bg-background">Log</button>
        </form>
      </div>

      <div className="rounded-2xl border border-card-border bg-card p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Resources</p>
        {skill.resources.length === 0 ? (
          <p className="mt-1 text-sm text-text-muted">No resources saved yet.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {skill.resources.map((r) => (
              <li key={r.id} className="text-sm text-text-body">
                {r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="text-deep-sage hover:underline">{r.title}</a> : r.title}
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addResource} className="mt-3 flex gap-2 border-t border-card-border pt-3">
          <input placeholder="Resource title" value={resourceForm.title} onChange={(e) => setResourceForm((f) => ({ ...f, title: e.target.value }))} className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1 text-xs" />
          <input placeholder="URL (optional)" value={resourceForm.url} onChange={(e) => setResourceForm((f) => ({ ...f, url: e.target.value }))} className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1 text-xs" />
          <button type="submit" className="rounded-lg border border-card-border px-3 py-1 text-xs hover:bg-background">Save</button>
        </form>
      </div>
    </div>
  );
}

export default function SkillsPanel() {
  const [skills, setSkills] = useState<SkillSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState({ name: "", category: "", targetLevel: "" });

  function load() {
    fetch("/api/skills").then((r) => r.json()).then((d) => setSkills(d.skills ?? [])).catch(() => setSkills([]));
  }
  useEffect(load, []);

  async function addSkill(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    await fetch("/api/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: form.name.trim(), category: form.category.trim() || undefined, targetLevel: form.targetLevel.trim() || undefined }),
    });
    setForm({ name: "", category: "", targetLevel: "" });
    load();
  }

  if (selectedId !== null) return <SkillDetail skillId={selectedId} onBack={() => { setSelectedId(null); load(); }} />;

  return (
    <div className="space-y-5">
      <form onSubmit={addSkill} className="flex flex-wrap gap-2 rounded-2xl border border-card-border bg-card p-4">
        <input placeholder="Skill name (e.g. Python)" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="flex-1 min-w-[10rem] rounded-lg border border-card-border bg-background px-3 py-2 text-sm" />
        <input placeholder="Category" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className="rounded-lg border border-card-border bg-background px-3 py-2 text-sm" />
        <input placeholder="What does 'good enough' look like?" value={form.targetLevel} onChange={(e) => setForm((f) => ({ ...f, targetLevel: e.target.value }))} className="flex-1 min-w-[10rem] rounded-lg border border-card-border bg-background px-3 py-2 text-sm" />
        <button type="submit" className="rounded-lg bg-dark-sage px-4 py-2 text-sm font-medium text-white">Add Skill</button>
      </form>

      {skills === null ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading skills…</div>
      ) : skills.length === 0 ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-center text-sm text-muted">No skills yet — add one above, or tell AIRA what you want to get better at.</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {skills.map((s) => (
            <button key={s.id} onClick={() => setSelectedId(s.id)} className="flex flex-col gap-1.5 rounded-2xl border border-card-border bg-card p-4 text-left transition-colors hover:border-accent-sage">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-foreground">{s.name}</p>
                <span className="shrink-0 rounded-full bg-light-sage px-2 py-0.5 text-[10px] font-medium text-deep-sage">{STATUS_LABEL[s.status] ?? s.status}</span>
              </div>
              {s.category && <p className="text-[11px] text-text-muted">{s.category}</p>}
              <p className="text-[11px] text-text-muted">{s.activityCount} activity(ies) · {s.totalMinutes} min · {s.resourceCount} resource(s)</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
