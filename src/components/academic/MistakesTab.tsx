"use client";

import { useEffect, useState } from "react";

type Mistake = {
  id: number;
  category: string;
  studentAnswer: string;
  expectedAnswer: string | null;
  explanation: string | null;
  notes: string | null;
  reviewed: boolean;
  occurrences: number;
  reviewStatus: "unresolved" | "resolved";
  createdAt: string;
  subject: { name: string };
  topic: { name: string } | null;
  question: { id: number; prompt: string; type: string; assessmentId: number; correctAnswer: string | null };
};

type Recommendation = {
  subjectId: number;
  subjectName: string;
  topicId: number | null;
  topicName: string | null;
  unresolvedCount: number;
  maxOccurrences: number;
  reason: string;
};

const CATEGORY_LABEL: Record<string, string> = {
  conceptual: "Conceptual",
  calculation: "Calculation",
  formula: "Formula",
  missing_keywords: "Missing keywords",
  misreading: "Misreading the question",
  incomplete: "Incomplete answer",
  unit_error: "Unit error",
  other: "Other",
};

function MistakeRow({ m, onChange }: { m: Mistake; onChange: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [notesDraft, setNotesDraft] = useState(m.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [practiceMessage, setPracticeMessage] = useState<string | null>(null);

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    try {
      await fetch(`/api/mistakes/${m.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      onChange();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      await fetch(`/api/mistakes/${m.id}`, { method: "DELETE" });
      onChange();
    } finally {
      setBusy(false);
    }
  }

  async function handlePracticeAgain() {
    setBusy(true);
    setPracticeMessage(null);
    try {
      const res = await fetch(`/api/mistakes/${m.id}/practice`, { method: "POST" });
      const data = await res.json().catch(() => null);
      setPracticeMessage(
        res.ok
          ? `New practice assessment created (${data?.questions?.length ?? 0} questions) — find it in the Practice Centre tab.`
          : data?.error || "Couldn't generate practice questions right now.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-card-border bg-background px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => setExpanded((v) => !v)} className="flex-1 text-left text-sm">
          {m.question.prompt}
        </button>
        <div className="flex shrink-0 items-center gap-1.5">
          {m.occurrences > 1 && (
            <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-medium text-red-500">
              {m.occurrences}× wrong
            </span>
          )}
          {m.reviewed && <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-600">Reviewed</span>}
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
              m.reviewStatus === "resolved" ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600"
            }`}
          >
            {m.reviewStatus === "resolved" ? "Corrected" : "Unresolved"}
          </span>
        </div>
      </div>
      <p className="text-xs text-muted">
        {m.subject.name}
        {m.topic ? ` · ${m.topic.name}` : ""} · {CATEGORY_LABEL[m.category] ?? m.category}
      </p>

      {expanded && (
        <div className="space-y-2 border-t border-card-border pt-2">
          <p className="text-xs">
            <span className="text-muted">Your answer: </span>
            {m.studentAnswer}
          </p>
          {m.expectedAnswer && (
            <p className="text-xs">
              <span className="text-muted">Correct answer: </span>
              {m.expectedAnswer}
            </p>
          )}
          {m.explanation && <p className="text-xs text-muted">{m.explanation}</p>}

          <div className="space-y-1">
            <p className="text-xs text-muted">Your notes</p>
            <div className="flex gap-2">
              <textarea
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                rows={2}
                placeholder="Add your own note about this mistake…"
                className="flex-1 rounded-lg border border-card-border bg-card px-2 py-1.5 text-xs"
              />
              <button
                onClick={() => patch({ notes: notesDraft.trim() || null })}
                disabled={busy}
                className="shrink-0 self-start rounded-lg border border-card-border px-2 py-1 text-xs hover:bg-card disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => patch({ reviewed: !m.reviewed })}
              disabled={busy}
              className="rounded-lg border border-card-border px-2 py-1 text-xs hover:bg-card disabled:opacity-50"
            >
              {m.reviewed ? "Mark not reviewed" : "Mark reviewed"}
            </button>
            <button
              onClick={() => patch({ reviewStatus: m.reviewStatus === "resolved" ? "unresolved" : "resolved" })}
              disabled={busy}
              className="rounded-lg border border-card-border px-2 py-1 text-xs hover:bg-card disabled:opacity-50"
            >
              {m.reviewStatus === "resolved" ? "Reopen as unresolved" : "Mark resolved"}
            </button>
            <button
              onClick={handlePracticeAgain}
              disabled={busy}
              className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-2 py-1 text-xs font-medium text-white disabled:opacity-50"
            >
              Practise again
            </button>
            {!confirmingDelete ? (
              <button
                onClick={() => setConfirmingDelete(true)}
                disabled={busy}
                className="rounded-lg border border-red-500/30 px-2 py-1 text-xs text-red-500 hover:bg-red-500/10 disabled:opacity-50"
              >
                Delete
              </button>
            ) : (
              <span className="flex items-center gap-1.5 text-xs">
                Delete this mistake permanently?
                <button onClick={handleDelete} className="rounded-lg bg-red-500 px-2 py-1 text-xs font-medium text-white">
                  Yes, delete
                </button>
                <button onClick={() => setConfirmingDelete(false)} className="rounded-lg border border-card-border px-2 py-1 text-xs">
                  Cancel
                </button>
              </span>
            )}
          </div>
          {practiceMessage && <p className="text-xs text-accent-sage">{practiceMessage}</p>}
        </div>
      )}
    </div>
  );
}

export default function MistakesTab() {
  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [filter, setFilter] = useState<"unresolved" | "resolved" | "all">("unresolved");
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    const query = filter === "all" ? "" : `?status=${filter}`;
    Promise.all([
      fetch(`/api/mistakes${query}`).then((r) => r.json()),
      fetch("/api/mistakes/recommendations").then((r) => r.json()),
    ])
      .then(([m, r]) => {
        setMistakes(m);
        setRecommendations(r);
      })
      .finally(() => setLoading(false));
  }

  useEffect(load, [filter]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-card-border bg-card p-4 text-xs text-muted">
        Every wrong answer from a marked assessment is logged here automatically, deduplicated per question — getting the
        same question wrong again increases its count instead of creating a duplicate.
      </div>

      {recommendations.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-card-border bg-card p-4">
          <h2 className="text-sm font-medium">Recommended revision, from your real mistakes</h2>
          <div className="space-y-1.5">
            {recommendations.map((r) => (
              <div key={`${r.subjectId}-${r.topicId ?? "none"}`} className="rounded-lg border border-card-border bg-background px-3 py-2">
                <p className="text-sm">
                  {r.subjectName}
                  {r.topicName ? ` · ${r.topicName}` : ""}
                </p>
                <p className="text-xs text-muted">{r.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-2">
        {(["unresolved", "resolved", "all"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full px-3 py-1.5 text-xs transition-colors ${
              filter === f ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "border border-card-border text-muted hover:text-foreground"
            }`}
          >
            {f === "unresolved" ? "Unresolved" : f === "resolved" ? "Corrected" : "All"}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading mistakes…</div>
      ) : mistakes.length === 0 ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">
          {filter === "unresolved" ? "No unresolved mistakes — nice work." : "Nothing here yet."}
        </div>
      ) : (
        <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
          {mistakes.map((m) => (
            <MistakeRow key={m.id} m={m} onChange={load} />
          ))}
        </div>
      )}
    </div>
  );
}
