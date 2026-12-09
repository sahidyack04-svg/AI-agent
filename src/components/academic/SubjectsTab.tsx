"use client";

import { useEffect, useState } from "react";

type Topic = { id: number; name: string; learningObjective: string | null; status: string };
type Term = { id: number; name: string };
type Chapter = {
  id: number;
  name: string;
  unit: string | null;
  status: string;
  number: number | null;
  estimatedStudyMinutes: number | null;
  textbookReference: string | null;
  termId: number | null;
  term: Term | null;
  topics: Topic[];
};
type Subject = {
  id: number;
  name: string;
  chapters: Chapter[];
  difficulty: string | null;
  priorityToImprove: boolean;
  targetScore: number | null;
  targetGrade: string | null;
  confirmed: boolean;
  code: string | null;
  subjectType: string | null;
  textbook: string | null;
  teacherName: string | null;
  examStructureType: string | null;
  examMaxMarks: number | null;
  examWrittenMarks: number | null;
  examPracticalMarks: number | null;
  examInternalMarks: number | null;
  examMcqMarks: number | null;
  examTheoryMarks: number | null;
  examDurationMinutes: number | null;
};

const DIFFICULTIES = ["easy", "moderate", "difficult"];
const CHAPTER_STATUSES = ["pending", "studying", "completed", "revising"] as const;
const CHAPTER_STATUS_LABEL: Record<string, string> = {
  pending: "Not started",
  studying: "Studying",
  completed: "Completed",
  revising: "Needs revision",
};

function ChapterRow({ chapter, terms, onChanged }: { chapter: Chapter; terms: Term[]; onChanged: () => void }) {
  const [newTopic, setNewTopic] = useState("");

  async function patchChapter(patch: Record<string, unknown>) {
    await fetch("/api/chapters", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: chapter.id, ...patch }),
    });
    onChanged();
  }

  async function removeChapter() {
    await fetch(`/api/chapters?id=${chapter.id}`, { method: "DELETE" });
    onChanged();
  }

  async function addTopic(e: React.FormEvent) {
    e.preventDefault();
    if (!newTopic.trim()) return;
    await fetch("/api/topics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chapterId: chapter.id, name: newTopic.trim() }),
    });
    setNewTopic("");
    onChanged();
  }

  async function removeTopic(id: number) {
    await fetch(`/api/topics?id=${id}`, { method: "DELETE" });
    onChanged();
  }

  return (
    <div className="rounded-lg border border-card-border bg-card p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          defaultValue={chapter.name}
          onBlur={(e) => e.target.value.trim() && e.target.value !== chapter.name && patchChapter({ name: e.target.value })}
          className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1 text-xs font-medium"
        />
        <select
          value={chapter.status}
          onChange={(e) => patchChapter({ status: e.target.value })}
          className="rounded-lg border border-card-border bg-background px-2 py-1 text-[11px]"
        >
          {CHAPTER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {CHAPTER_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <button onClick={removeChapter} className="text-[11px] text-muted hover:text-foreground">
          Remove
        </button>
      </div>

      <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <input
          defaultValue={chapter.unit ?? ""}
          onBlur={(e) => patchChapter({ unit: e.target.value || null })}
          placeholder="Unit"
          className="rounded-lg border border-card-border bg-background px-2 py-1 text-[11px]"
        />
        <input
          defaultValue={chapter.number ?? ""}
          onBlur={(e) => patchChapter({ number: e.target.value ? Number(e.target.value) : null })}
          placeholder="Chapter #"
          type="number"
          className="rounded-lg border border-card-border bg-background px-2 py-1 text-[11px]"
        />
        <select
          value={chapter.termId ?? ""}
          onChange={(e) => patchChapter({ termId: e.target.value ? Number(e.target.value) : null })}
          className="rounded-lg border border-card-border bg-background px-2 py-1 text-[11px]"
        >
          <option value="">No term</option>
          {terms.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <input
          defaultValue={chapter.estimatedStudyMinutes ?? ""}
          onBlur={(e) => patchChapter({ estimatedStudyMinutes: e.target.value ? Number(e.target.value) : null })}
          placeholder="Study mins"
          type="number"
          className="rounded-lg border border-card-border bg-background px-2 py-1 text-[11px]"
        />
      </div>
      <input
        defaultValue={chapter.textbookReference ?? ""}
        onBlur={(e) => patchChapter({ textbookReference: e.target.value || null })}
        placeholder="Textbook reference (e.g. page 42-58)"
        className="mt-1.5 w-full rounded-lg border border-card-border bg-background px-2 py-1 text-[11px]"
      />

      <div className="mt-2 space-y-1 pl-2">
        {chapter.topics.map((t) => (
          <div key={t.id} className="flex items-center gap-2 text-[11px] text-muted">
            <span className="flex-1">{t.name}</span>
            <button onClick={() => removeTopic(t.id)} className="hover:text-foreground">
              ×
            </button>
          </div>
        ))}
        <form onSubmit={addTopic} className="flex gap-1.5">
          <input
            value={newTopic}
            onChange={(e) => setNewTopic(e.target.value)}
            placeholder="Add topic"
            className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1 text-[11px]"
          />
          <button type="submit" className="rounded-lg border border-card-border px-2 py-1 text-[11px] hover:bg-background">
            Add
          </button>
        </form>
      </div>
    </div>
  );
}

function SubjectRow({ subject, terms, onChanged }: { subject: Subject; terms: Term[]; onChanged: () => void }) {
  const [form, setForm] = useState({
    difficulty: subject.difficulty ?? "",
    priorityToImprove: subject.priorityToImprove,
    targetScore: subject.targetScore?.toString() ?? "",
    targetGrade: subject.targetGrade ?? "",
    confirmed: subject.confirmed,
  });
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [newChapter, setNewChapter] = useState("");

  async function patch(partial: Partial<typeof form>) {
    const next = { ...form, ...partial };
    setForm(next);
    await fetch("/api/subjects", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: subject.id,
        difficulty: next.difficulty || null,
        priorityToImprove: next.priorityToImprove,
        targetScore: next.targetScore ? Number(next.targetScore) : null,
        targetGrade: next.targetGrade || null,
        confirmed: next.confirmed,
      }),
    });
    onChanged();
  }

  async function patchDetail(patch: Record<string, unknown>) {
    await fetch("/api/subjects", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: subject.id, ...patch }),
    });
    onChanged();
  }

  async function remove() {
    setError(null);
    const res = await fetch(`/api/subjects?id=${subject.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Couldn't remove this subject.");
      return;
    }
    onChanged();
  }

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

  const totalChapters = subject.chapters.length;
  const totalTopics = subject.chapters.reduce((n, c) => n + c.topics.length, 0);
  const completedChapters = subject.chapters.filter((c) => c.status === "completed").length;

  return (
    <div className="rounded-xl border border-card-border bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button onClick={() => setExpanded((e) => !e)} className="flex-1 text-left">
          <p className="text-sm font-medium">{subject.name}</p>
          <p className="text-xs text-muted">
            {totalChapters} chapter{totalChapters === 1 ? "" : "s"}
            {totalTopics > 0 ? ` · ${totalTopics} topics` : ""}
            {totalChapters > 0 ? ` · ${completedChapters}/${totalChapters} completed` : ""}
          </p>
        </button>
        <button onClick={remove} className="rounded-lg border border-card-border px-2 py-1 text-xs text-muted hover:text-foreground">
          Remove
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <select
          value={form.difficulty}
          onChange={(e) => patch({ difficulty: e.target.value })}
          className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
        >
          <option value="">Difficulty…</option>
          {DIFFICULTIES.map((d) => (
            <option key={d} value={d}>
              {d[0].toUpperCase() + d.slice(1)}
            </option>
          ))}
        </select>

        <input
          value={form.targetScore}
          onChange={(e) => patch({ targetScore: e.target.value })}
          placeholder="Target score"
          type="number"
          className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
        />

        <input
          value={form.targetGrade}
          onChange={(e) => patch({ targetGrade: e.target.value })}
          placeholder="Target grade"
          className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
        />

        <label className="flex items-center gap-1.5 text-xs text-muted">
          <input type="checkbox" checked={form.priorityToImprove} onChange={(e) => patch({ priorityToImprove: e.target.checked })} />
          Priority to improve
        </label>
      </div>

      <label className="mt-2 flex items-center gap-1.5 text-xs text-muted">
        <input type="checkbox" checked={form.confirmed} onChange={(e) => patch({ confirmed: e.target.checked })} />
        Currently studying this subject
      </label>

      {error && <p className="mt-2 text-xs text-red-500">{error}</p>}

      <button onClick={() => setExpanded((e) => !e)} className="mt-2 text-xs text-accent-sage">
        {expanded ? "Hide details" : "Show subject details, chapters & topics"}
      </button>

      {expanded && (
        <div className="mt-3 space-y-3 border-t border-card-border pt-3">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            <input
              defaultValue={subject.code ?? ""}
              onBlur={(e) => patchDetail({ code: e.target.value || null })}
              placeholder="Subject code"
              className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
            />
            <input
              defaultValue={subject.subjectType ?? ""}
              onBlur={(e) => patchDetail({ subjectType: e.target.value || null })}
              placeholder="Subject type"
              className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
            />
            <input
              defaultValue={subject.textbook ?? ""}
              onBlur={(e) => patchDetail({ textbook: e.target.value || null })}
              placeholder="Textbook"
              className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
            />
            <input
              defaultValue={subject.teacherName ?? ""}
              onBlur={(e) => patchDetail({ teacherName: e.target.value || null })}
              placeholder="Teacher name"
              className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
            />
          </div>

          <div>
            <p className="text-xs font-medium text-muted">Examination structure</p>
            <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <input
                defaultValue={subject.examStructureType ?? ""}
                onBlur={(e) => patchDetail({ examStructureType: e.target.value || null })}
                placeholder="Exam type"
                className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
              />
              <input
                defaultValue={subject.examMaxMarks ?? ""}
                onBlur={(e) => patchDetail({ examMaxMarks: e.target.value ? Number(e.target.value) : null })}
                placeholder="Max marks"
                type="number"
                className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
              />
              <input
                defaultValue={subject.examWrittenMarks ?? ""}
                onBlur={(e) => patchDetail({ examWrittenMarks: e.target.value ? Number(e.target.value) : null })}
                placeholder="Written marks"
                type="number"
                className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
              />
              <input
                defaultValue={subject.examPracticalMarks ?? ""}
                onBlur={(e) => patchDetail({ examPracticalMarks: e.target.value ? Number(e.target.value) : null })}
                placeholder="Practical marks"
                type="number"
                className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
              />
              <input
                defaultValue={subject.examInternalMarks ?? ""}
                onBlur={(e) => patchDetail({ examInternalMarks: e.target.value ? Number(e.target.value) : null })}
                placeholder="Internal / coursework"
                type="number"
                className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
              />
              <input
                defaultValue={subject.examMcqMarks ?? ""}
                onBlur={(e) => patchDetail({ examMcqMarks: e.target.value ? Number(e.target.value) : null })}
                placeholder="MCQ marks"
                type="number"
                className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
              />
              <input
                defaultValue={subject.examTheoryMarks ?? ""}
                onBlur={(e) => patchDetail({ examTheoryMarks: e.target.value ? Number(e.target.value) : null })}
                placeholder="Theory marks"
                type="number"
                className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
              />
              <input
                defaultValue={subject.examDurationMinutes ?? ""}
                onBlur={(e) => patchDetail({ examDurationMinutes: e.target.value ? Number(e.target.value) : null })}
                placeholder="Duration (mins)"
                type="number"
                className="rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-muted">Chapters &amp; topics</p>
            <div className="mt-1.5 space-y-1.5">
              {subject.chapters.map((c) => (
                <ChapterRow key={c.id} chapter={c} terms={terms} onChanged={onChanged} />
              ))}
            </div>
            <form onSubmit={addChapter} className="mt-1.5 flex gap-1.5">
              <input
                value={newChapter}
                onChange={(e) => setNewChapter(e.target.value)}
                placeholder="Add chapter"
                className="flex-1 rounded-lg border border-card-border bg-card px-2 py-1 text-xs"
              />
              <button type="submit" className="rounded-lg border border-card-border px-2 py-1 text-xs hover:bg-background">
                Add
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SubjectsTab() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [loading, setLoading] = useState(true);
  const [newSubject, setNewSubject] = useState("");

  function load() {
    Promise.all([fetch("/api/subjects").then((r) => r.json()), fetch("/api/terms").then((r) => r.json())])
      .then(([subs, terms]) => {
        setSubjects(subs);
        setTerms(terms);
      })
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function addSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!newSubject.trim()) return;
    await fetch("/api/subjects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newSubject.trim() }),
    });
    setNewSubject("");
    load();
  }

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading subjects…</div>;

  return (
    <div className="space-y-4 rounded-2xl border border-card-border bg-card p-5">
      <h2 className="text-sm font-medium">My Subjects</h2>
      <p className="text-xs text-muted">
        Confirm which subjects you study, mark the ones you find difficult or want to focus on, and set target scores or grades. Expand
        a subject to manage its chapters, topics, and examination structure.
      </p>

      {subjects.length === 0 ? (
        <p className="text-xs text-muted">
          No subjects yet — add your syllabus from the My Syllabus tab, or add a subject manually below.
        </p>
      ) : (
        <div className="space-y-2">
          {subjects.map((s) => (
            <SubjectRow key={s.id} subject={s} terms={terms} onChanged={load} />
          ))}
        </div>
      )}

      <form onSubmit={addSubject} className="flex gap-2 border-t border-card-border pt-4">
        <input
          value={newSubject}
          onChange={(e) => setNewSubject(e.target.value)}
          placeholder="Add a subject manually"
          className="flex-1 rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm"
        />
        <button type="submit" className="rounded-lg border border-card-border px-3 py-1.5 text-sm hover:bg-background">
          Add
        </button>
      </form>
    </div>
  );
}
