"use client";

import { useEffect, useState } from "react";

type Chapter = { id: number; name: string; status: "pending" | "completed" | "revising"; order: number };
type Score = { id: number; score: number; maxScore: number; label: string | null; date: string; chapter: { name: string } | null };
type Subject = { id: number; name: string; chapters: Chapter[]; scores: Score[] };

const STATUS_LABEL: Record<Chapter["status"], string> = {
  pending: "Pending",
  completed: "Completed",
  revising: "Revising",
};

function ProgressBar({ percent }: { percent: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-background">
        <div
          className="h-full rounded-full bg-gradient-to-r from-accent-blue to-accent-violet transition-all"
          style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
        />
      </div>
      <span className="w-10 shrink-0 text-right text-xs text-muted">{Math.round(percent)}%</span>
    </div>
  );
}

function weakChapters(subject: Subject): Chapter[] {
  const lowScoreChapterIds = new Set(
    subject.scores.filter((s) => s.maxScore > 0 && s.score / s.maxScore < 0.6).map((s) => s.chapter?.name),
  );
  return subject.chapters.filter((c) => c.status === "revising" || lowScoreChapterIds.has(c.name));
}

function SubjectCard({ subject, onChanged }: { subject: Subject; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [newChapter, setNewChapter] = useState("");
  const [scoreForm, setScoreForm] = useState({ chapterId: "", score: "", maxScore: "", label: "" });

  const total = subject.chapters.length;
  const completed = subject.chapters.filter((c) => c.status === "completed").length;
  const percent = total === 0 ? 0 : (completed / total) * 100;
  const weak = weakChapters(subject);

  async function addChapter(e: React.FormEvent) {
    e.preventDefault();
    if (!newChapter.trim()) return;
    await fetch("/api/chapters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subjectId: subject.id, name: newChapter.trim() }),
    });
    setNewChapter("");
    onChanged();
  }

  async function setStatus(id: number, status: Chapter["status"]) {
    await fetch("/api/chapters", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    onChanged();
  }

  async function addScore(e: React.FormEvent) {
    e.preventDefault();
    const score = Number(scoreForm.score);
    const maxScore = Number(scoreForm.maxScore);
    if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0) return;
    await fetch("/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subjectId: subject.id,
        chapterId: scoreForm.chapterId ? Number(scoreForm.chapterId) : null,
        score,
        maxScore,
        label: scoreForm.label || undefined,
      }),
    });
    setScoreForm({ chapterId: "", score: "", maxScore: "", label: "" });
    onChanged();
  }

  return (
    <div className="rounded-2xl border border-card-border bg-card p-4">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-4 text-left">
        <div className="flex-1">
          <p className="text-sm font-medium">{subject.name}</p>
          <p className="text-xs text-muted">
            {completed}/{total} chapters · {weak.length > 0 ? `${weak.length} weak topic(s)` : "on track"}
          </p>
        </div>
        <div className="w-32"><ProgressBar percent={percent} /></div>
      </button>

      {open && (
        <div className="mt-4 space-y-4 border-t border-card-border pt-4">
          {total === 0 && <p className="text-xs text-muted">No chapters yet — add your syllabus below.</p>}

          <ul className="space-y-1.5">
            {subject.chapters.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg bg-background px-3 py-1.5 text-sm">
                <span>{c.name}</span>
                <div className="flex gap-1">
                  {(["pending", "revising", "completed"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setStatus(c.id, s)}
                      className={`rounded-full px-2 py-0.5 text-[10px] ${
                        c.status === s
                          ? "bg-gradient-to-br from-accent-blue to-accent-violet text-white"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {STATUS_LABEL[s]}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>

          <form onSubmit={addChapter} className="flex gap-2">
            <input
              value={newChapter}
              onChange={(e) => setNewChapter(e.target.value)}
              placeholder="Add chapter name"
              className="flex-1 rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm"
            />
            <button type="submit" className="rounded-lg border border-card-border px-3 py-1.5 text-sm hover:bg-background">
              Add
            </button>
          </form>

          <div>
            <p className="text-xs font-medium text-muted">Recent test scores</p>
            {subject.scores.length === 0 ? (
              <p className="mt-1 text-xs text-muted">No scores recorded yet.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {subject.scores.slice(0, 5).map((s) => (
                  <li key={s.id} className="text-xs text-muted">
                    {s.score}/{s.maxScore}{s.chapter ? ` — ${s.chapter.name}` : ""}{s.label ? ` (${s.label})` : ""} ·{" "}
                    {new Date(s.date).toLocaleDateString()}
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={addScore} className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <select
                value={scoreForm.chapterId}
                onChange={(e) => setScoreForm((f) => ({ ...f, chapterId: e.target.value }))}
                className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
              >
                <option value="">Whole subject</option>
                {subject.chapters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <input
                placeholder="Score"
                type="number"
                value={scoreForm.score}
                onChange={(e) => setScoreForm((f) => ({ ...f, score: e.target.value }))}
                className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
              />
              <input
                placeholder="Out of"
                type="number"
                value={scoreForm.maxScore}
                onChange={(e) => setScoreForm((f) => ({ ...f, maxScore: e.target.value }))}
                className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
              />
              <button type="submit" className="rounded-lg border border-card-border px-2 py-1 text-xs hover:bg-background">
                Record
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudyProgressPanel() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);

  function load() {
    fetch("/api/subjects")
      .then((r) => r.json())
      .then(setSubjects)
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading study progress…</div>;

  return (
    <div className="space-y-3">
      {subjects.map((s) => (
        <SubjectCard key={s.id} subject={s} onChanged={load} />
      ))}
    </div>
  );
}
