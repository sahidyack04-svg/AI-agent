"use client";

import { useEffect, useState } from "react";

type Chapter = { id: number; name: string; subject: { name: string } };
type Term = {
  id: number;
  name: string;
  startDate: string | null;
  endDate: string | null;
  examDate: string | null;
  syllabusCoverage: string | null;
  status: string;
  chapters: Chapter[];
};

const STATUSES = ["upcoming", "current", "completed"];

function toDateInput(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

function TermRow({ term, onChanged }: { term: Term; onChanged: () => void }) {
  const [form, setForm] = useState({
    startDate: toDateInput(term.startDate),
    endDate: toDateInput(term.endDate),
    examDate: toDateInput(term.examDate),
    syllabusCoverage: term.syllabusCoverage ?? "",
  });

  async function patch(patch: Record<string, unknown>) {
    await fetch("/api/terms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: term.id, ...patch }),
    });
    onChanged();
  }

  async function remove() {
    const res = await fetch(`/api/terms?id=${term.id}`, { method: "DELETE" });
    if (res.ok) onChanged();
  }

  return (
    <div className="rounded-xl border border-card-border bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{term.name}</p>
        <div className="flex items-center gap-2">
          <select
            value={term.status}
            onChange={(e) => patch({ status: e.target.value })}
            className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
          <button onClick={remove} className="text-xs text-muted hover:text-foreground">
            Remove
          </button>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        <label className="space-y-0.5 text-[10px] text-muted">
          Start date
          <input
            type="date"
            value={form.startDate}
            onChange={(e) => {
              setForm((f) => ({ ...f, startDate: e.target.value }));
              patch({ startDate: e.target.value || null });
            }}
            className="w-full rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
          />
        </label>
        <label className="space-y-0.5 text-[10px] text-muted">
          End date
          <input
            type="date"
            value={form.endDate}
            onChange={(e) => {
              setForm((f) => ({ ...f, endDate: e.target.value }));
              patch({ endDate: e.target.value || null });
            }}
            className="w-full rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
          />
        </label>
        <label className="space-y-0.5 text-[10px] text-muted">
          Exam date
          <input
            type="date"
            value={form.examDate}
            onChange={(e) => {
              setForm((f) => ({ ...f, examDate: e.target.value }));
              patch({ examDate: e.target.value || null });
            }}
            className="w-full rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
          />
        </label>
      </div>

      <input
        value={form.syllabusCoverage}
        onChange={(e) => setForm((f) => ({ ...f, syllabusCoverage: e.target.value }))}
        onBlur={(e) => patch({ syllabusCoverage: e.target.value || null })}
        placeholder="Syllabus coverage notes for this term"
        className="mt-1.5 w-full rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
      />

      <div className="mt-2">
        <p className="text-[11px] font-medium text-muted">Chapters assigned to this term</p>
        {term.chapters.length === 0 ? (
          <p className="text-[11px] text-muted">None yet — assign chapters from the Subjects tab.</p>
        ) : (
          <ul className="mt-1 space-y-0.5 text-[11px] text-muted">
            {term.chapters.map((c) => (
              <li key={c.id}>
                {c.subject.name} — {c.name}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default function TermsTab() {
  const [terms, setTerms] = useState<Term[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTerm, setNewTerm] = useState("");

  function load() {
    fetch("/api/terms")
      .then((r) => r.json())
      .then(setTerms)
      .finally(() => setLoading(false));
  }
  useEffect(load, []);

  async function addTerm(e: React.FormEvent) {
    e.preventDefault();
    if (!newTerm.trim()) return;
    await fetch("/api/terms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newTerm.trim() }),
    });
    setNewTerm("");
    load();
  }

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading terms…</div>;

  return (
    <div className="space-y-4 rounded-2xl border border-card-border bg-card p-5">
      <h2 className="text-sm font-medium">Academic Year &amp; Terms</h2>
      <p className="text-xs text-muted">
        Define how your school divides the academic year — any number of terms, with your own names (e.g. Term 1, Semester A, …).
      </p>

      {terms.length === 0 ? (
        <p className="text-xs text-muted">No terms yet — add your first one below.</p>
      ) : (
        <div className="space-y-2">
          {terms.map((t) => (
            <TermRow key={t.id} term={t} onChanged={load} />
          ))}
        </div>
      )}

      <form onSubmit={addTerm} className="flex gap-2 border-t border-card-border pt-4">
        <input
          value={newTerm}
          onChange={(e) => setNewTerm(e.target.value)}
          placeholder="e.g. Term 1"
          className="flex-1 rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm"
        />
        <button type="submit" className="rounded-lg border border-card-border px-3 py-1.5 text-sm hover:bg-background">
          Add term
        </button>
      </form>
    </div>
  );
}
