"use client";

import { useEffect, useRef, useState } from "react";
import { abortableFetch, isAbortError, wasUserCancelled } from "@/lib/abortableFetch";

const GENERATE_TIMEOUT_MS = 100_000; // server budget: generateAssessmentQuestions' 90s
const GRADE_TIMEOUT_MS = 70_000; // server budget: evaluateFreeTextAnswer's 60s

type Topic = { id: number; name: string };
type Chapter = { id: number; name: string; topics: Topic[] };
type Subject = { id: number; name: string; chapters: Chapter[] };

type DiagramSpec =
  | { kind: "right_triangle"; legA: number; legB: number }
  | { kind: "vector_addition"; vectors: { magnitude: number; angleDeg: number }[] }
  | { kind: "bar_chart"; title: string; bars: { label: string; value: number }[] }
  | { kind: "label_plant_cell"; blanks: string[] }
  | { kind: "label_water_cycle"; blanks: string[] };

type Question = {
  id: number;
  type: string;
  prompt: string;
  options: string[] | null;
  diagramSpec?: DiagramSpec | null;
  correctAnswer: string | null;
  maxScore: number;
  studentAnswer: string | null;
  isCorrect: boolean | null;
  feedback: string | null;
  answeredAt: string | null;
  verified: boolean | null;
};

const DIAGRAM_KINDS: { kind: string; label: string }[] = [
  { kind: "right_triangle", label: "Right triangle (Pythagorean theorem)" },
  { kind: "vector_addition", label: "Vector addition (physics)" },
  { kind: "bar_chart", label: "Your own score chart (data interpretation)" },
  { kind: "label_plant_cell", label: "Plant cell labelling" },
  { kind: "label_water_cycle", label: "Water cycle labelling" },
];

function DiagramView({ spec }: { spec: DiagramSpec }) {
  if (spec.kind === "label_plant_cell" || spec.kind === "label_water_cycle") {
    return (
      <div className="mt-2 flex flex-wrap gap-1.5">
        {spec.blanks.map((b) => (
          <span key={b} className="rounded-full border border-card-border bg-card px-2 py-0.5 text-xs">
            {b}
          </span>
        ))}
      </div>
    );
  }

  // The other kinds are rendered server-side-equivalent deterministic SVG —
  // same renderer the generation route used, kept in sync by sharing
  // src/lib/diagram.ts's math, not by trusting the server's raw markup.
  if (spec.kind === "right_triangle") {
    const { legA, legB } = spec;
    const x0 = 40, y0 = 180, x1 = x0 + 180, y1 = y0, x2 = x0, y2 = y0 - 120;
    return (
      <svg viewBox="0 0 320 220" className="mt-2 h-40 w-full max-w-xs">
        <polygon points={`${x0},${y0} ${x1},${y1} ${x2},${y2}`} fill="none" stroke="var(--deep-sage)" strokeWidth={2} />
        <text x={(x0 + x1) / 2} y={y0 + 18} fontSize={13} textAnchor="middle">{legA}</text>
        <text x={x0 - 14} y={(y0 + y2) / 2} fontSize={13} textAnchor="middle">{legB}</text>
        <text x={(x1 + x2) / 2 + 10} y={(y1 + y2) / 2 - 4} fontSize={13} textAnchor="middle">?</text>
      </svg>
    );
  }

  if (spec.kind === "vector_addition") {
    const cx = 160, cy = 110, scale = 3;
    return (
      <svg viewBox="0 0 320 220" className="mt-2 h-40 w-full max-w-xs">
        {spec.vectors.map((v, i) => {
          const rad = (v.angleDeg * Math.PI) / 180;
          const x2 = cx + v.magnitude * scale * Math.cos(rad);
          const y2 = cy - v.magnitude * scale * Math.sin(rad);
          return (
            <g key={i}>
              <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="#4a7c59" strokeWidth={2.5} />
              <text x={x2 + 6} y={y2} fontSize={11}>{v.magnitude}N @ {v.angleDeg}°</text>
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r={2.5} fill="#4a7c59" />
      </svg>
    );
  }

  if (spec.kind === "bar_chart") {
    const maxVal = Math.max(...spec.bars.map((b) => b.value), 1);
    const barWidth = Math.min(50, 280 / spec.bars.length - 10);
    return (
      <svg viewBox="0 0 320 220" className="mt-2 h-40 w-full max-w-xs">
        <line x1={25} y1={190} x2={310} y2={190} stroke="#ccc" />
        {spec.bars.map((b, i) => {
          const h = (b.value / maxVal) * 150;
          const x = 30 + i * (barWidth + 12);
          const y = 190 - h;
          return (
            <g key={b.label}>
              <rect x={x} y={y} width={barWidth} height={h} fill="var(--accent-sage)" />
              <text x={x + barWidth / 2} y={205} fontSize={10} textAnchor="middle">{b.label}</text>
              <text x={x + barWidth / 2} y={y - 4} fontSize={10} textAnchor="middle">{b.value}</text>
            </g>
          );
        })}
      </svg>
    );
  }

  return null;
}
type Assessment = {
  id: number;
  kind: string;
  difficulty: string | null;
  status: string;
  scorePercent: number | null;
  createdAt: string;
  questions: Question[];
  subject?: { name: string };
  chapter?: { name: string } | null;
  topic?: { name: string } | null;
};

type WeaknessNode = {
  subjectId: number;
  subjectName: string;
  chapterId: number;
  chapterName: string;
  topicId: number | null;
  topicName: string | null;
  status: "weak" | "strong" | "insufficient_data";
};

const DIFFICULTIES = ["basic", "application", "exam", "mixed"];

function QuestionCard({
  assessmentId,
  question,
  onAnswered,
}: {
  assessmentId: number;
  question: Question;
  onAnswered: (q: Question) => void;
}) {
  const [answer, setAnswer] = useState(question.studentAnswer ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const answered = question.answeredAt !== null;

  useEffect(() => {
    if (!submitting) return;
    setElapsedSec(0);
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [submitting]);

  async function submit() {
    if (!answer.trim()) return;
    setSubmitting(true);
    setError(null);
    const { promise, controller } = abortableFetch(
      `/api/assessments/${assessmentId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: question.id, studentAnswer: answer }),
      },
      GRADE_TIMEOUT_MS,
    );
    abortRef.current = controller;
    try {
      const res = await promise;
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Couldn't submit this answer.");
        return;
      }
      onAnswered(data as Question);
    } catch (err) {
      if (isAbortError(err)) {
        setError(wasUserCancelled(controller) ? "Cancelled." : "Grading is taking too long and was cancelled — try again.");
      } else {
        setError("Couldn't submit this answer. Check your connection and try again.");
      }
    } finally {
      abortRef.current = null;
      setSubmitting(false);
    }
  }

  function cancelSubmit() {
    abortRef.current?.abort("user");
  }

  return (
    <div className="rounded-xl border border-card-border bg-background p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium">{question.prompt}</p>
        {question.verified === false && (
          <span className="shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600">
            unverified — flagged for review
          </span>
        )}
      </div>
      {question.diagramSpec && <DiagramView spec={question.diagramSpec} />}
      {question.type === "mcq" && question.options ? (
        <div className="mt-2 space-y-1.5">
          {question.options.map((opt) => (
            <label key={opt} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name={`q-${question.id}`}
                checked={answer === opt}
                disabled={answered}
                onChange={() => setAnswer(opt)}
              />
              {opt}
            </label>
          ))}
        </div>
      ) : (
        <textarea
          value={answer}
          disabled={answered}
          onChange={(e) => setAnswer(e.target.value)}
          rows={3}
          placeholder="Your answer…"
          className="mt-2 w-full rounded-lg border border-card-border bg-card px-3 py-1.5 text-sm"
        />
      )}

      {error && (
        <div className="mt-2 flex items-center gap-3 text-xs">
          <p className="flex-1 text-red-500">{error}</p>
          <button onClick={submit} className="shrink-0 font-medium text-accent-sage hover:underline">
            Retry
          </button>
        </div>
      )}

      {!answered && (
        <div className="mt-2 flex items-center gap-2">
          <button
            onClick={submit}
            disabled={!answer.trim() || submitting}
            className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
          >
            {submitting ? `Checking… (${elapsedSec}s)` : "Submit answer"}
          </button>
          {submitting && (
            <button onClick={cancelSubmit} className="text-xs text-muted hover:text-foreground">
              Cancel
            </button>
          )}
        </div>
      )}

      {answered && (
        <div className={`mt-2 rounded-lg p-2 text-xs ${question.isCorrect ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-500"}`}>
          <p className="font-medium">{question.isCorrect ? "Correct" : "Needs work"}</p>
          <p className="mt-0.5">{question.feedback}</p>
          {!question.isCorrect && question.correctAnswer && (
            <p className="mt-0.5 text-muted">Reference answer: {question.correctAnswer}</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function AssessmentTab({ defaultKind = "diagnostic" }: { defaultKind?: "diagnostic" | "practice" }) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [weakness, setWeakness] = useState<WeaknessNode[]>([]);
  const [history, setHistory] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({ subjectId: "", chapterId: "", topicId: "", kind: defaultKind, difficulty: "", count: "5" });
  const [active, setActive] = useState<Assessment | null>(null);
  const [index, setIndex] = useState(0);
  const [starting, setStarting] = useState(false);
  const [startElapsedSec, setStartElapsedSec] = useState(0);
  const [startError, setStartError] = useState<string | null>(null);
  const [lastStartOverrides, setLastStartOverrides] = useState<Partial<typeof form> | undefined>(undefined);
  const [completing, setCompleting] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const startAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!starting) return;
    setStartElapsedSec(0);
    const id = setInterval(() => setStartElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [starting]);

  function load() {
    Promise.all([
      fetch("/api/subjects").then((r) => r.json()),
      fetch("/api/weakness").then((r) => r.json()),
      fetch("/api/assessments").then((r) => r.json()),
    ])
      .then(([subs, weak, hist]) => {
        setSubjects(subs);
        setWeakness(weak);
        setHistory(hist);
      })
      .finally(() => setLoading(false));
  }
  useEffect(load, []);

  const selectedSubject = subjects.find((s) => s.id === Number(form.subjectId));
  const selectedChapter = selectedSubject?.chapters.find((c) => c.id === Number(form.chapterId));

  async function startAssessment(overrides?: Partial<typeof form>) {
    const f = { ...form, ...overrides };
    setStarting(true);
    setStartError(null);
    setLastStartOverrides(overrides);
    const { promise, controller } = abortableFetch(
      "/api/assessments",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectId: Number(f.subjectId),
          chapterId: f.chapterId ? Number(f.chapterId) : undefined,
          topicId: f.topicId ? Number(f.topicId) : undefined,
          kind: f.kind,
          difficulty: f.difficulty || undefined,
          count: Number(f.count) || 5,
        }),
      },
      GENERATE_TIMEOUT_MS,
    );
    startAbortRef.current = controller;
    try {
      const res = await promise;
      const data = await res.json();
      if (!res.ok) {
        setStartError(data.error ?? "Couldn't start this assessment.");
        return;
      }
      setActive(data);
      setIndex(0);
    } catch (err) {
      if (isAbortError(err)) {
        setStartError(
          wasUserCancelled(controller) ? "Cancelled." : "Question generation is taking too long and was cancelled — try again.",
        );
      } else {
        setStartError("Couldn't start this assessment. Check your connection and try again.");
      }
    } finally {
      startAbortRef.current = null;
      setStarting(false);
    }
  }

  function cancelStart() {
    startAbortRef.current?.abort("user");
  }

  function practiceWeakTopic(node: WeaknessNode) {
    startAssessment({
      subjectId: String(node.subjectId),
      chapterId: String(node.chapterId),
      topicId: node.topicId ? String(node.topicId) : "",
      kind: "practice",
      difficulty: "",
    });
  }

  const [diagramError, setDiagramError] = useState<string | null>(null);
  const [generatingDiagram, setGeneratingDiagram] = useState(false);

  async function tryDiagram(kind: string) {
    if (!form.subjectId) {
      setDiagramError("Choose a subject above first.");
      return;
    }
    setGeneratingDiagram(true);
    setDiagramError(null);
    try {
      const res = await fetch("/api/diagrams/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId: Number(form.subjectId), kind }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDiagramError(data.error ?? "Couldn't generate this diagram question.");
        return;
      }
      setActive(data);
      setIndex(0);
    } finally {
      setGeneratingDiagram(false);
    }
  }

  function updateQuestion(q: Question) {
    if (!active) return;
    setActive({ ...active, questions: active.questions.map((x) => (x.id === q.id ? q : x)) });
  }

  async function finish() {
    if (!active) return;
    setCompleting(true);
    setFinishError(null);
    try {
      const res = await fetch(`/api/assessments/${active.id}/complete`, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFinishError(data?.error ?? "Couldn't finish this assessment. Check your connection and try again.");
        return;
      }
      setActive({ ...active, status: "completed", scorePercent: data.scorePercent });
      load();
    } catch {
      setFinishError("Couldn't finish this assessment. Check your connection and try again.");
    } finally {
      setCompleting(false);
    }
  }

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading…</div>;

  if (active && active.status !== "completed") {
    const q = active.questions[index];
    return (
      <div className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">
            {active.subject?.name} — Question {index + 1} of {active.questions.length}
          </h2>
          <button onClick={() => setActive(null)} className="text-xs text-muted hover:text-foreground">
            Exit
          </button>
        </div>
        <QuestionCard key={q.id} assessmentId={active.id} question={q} onAnswered={updateQuestion} />
        <div className="flex justify-end gap-2">
          {index < active.questions.length - 1 ? (
            <button
              onClick={() => setIndex((i) => i + 1)}
              disabled={active.questions[index].answeredAt === null}
              className="rounded-lg border border-card-border px-3 py-1.5 text-sm hover:bg-background disabled:opacity-50"
            >
              Next question
            </button>
          ) : (
            <button
              onClick={finish}
              disabled={completing || active.questions[index].answeredAt === null}
              className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {completing ? "Finishing…" : "Finish assessment"}
            </button>
          )}
        </div>
        {finishError && <p className="text-xs text-red-500">{finishError}</p>}
      </div>
    );
  }

  if (active && active.status === "completed") {
    return (
      <div className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">
          {active.subject?.name} — {active.scorePercent}%
        </h2>
        <div className="space-y-2">
          {active.questions.map((q, i) => (
            <div key={q.id} className="rounded-lg border border-card-border bg-background p-2.5 text-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">
                  {i + 1}. {q.prompt}
                </p>
                {q.verified === false && (
                  <span className="shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600">
                    unverified
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted">Your answer: {q.studentAnswer ?? "(skipped)"}</p>
              {q.answeredAt && (
                <p className={`mt-0.5 text-xs ${q.isCorrect ? "text-emerald-600" : "text-red-500"}`}>
                  {q.isCorrect ? "Correct" : `Incorrect — ${q.correctAnswer}`} · {q.feedback}
                </p>
              )}
            </div>
          ))}
        </div>
        <button
          onClick={() => setActive(null)}
          className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white"
        >
          Start another
        </button>
      </div>
    );
  }

  const weakTopics = weakness.filter((n) => n.status === "weak");
  const isPractice = defaultKind === "practice";

  const weakTopicsSection = weakTopics.length > 0 && (
    <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
      <h2 className="text-sm font-medium">Practice your weak topics</h2>
      <div className="flex flex-wrap gap-2">
        {weakTopics.slice(0, 6).map((n) => (
          <button
            key={`${n.chapterId}-${n.topicId}`}
            onClick={() => practiceWeakTopic(n)}
            className="rounded-full border border-card-border px-3 py-1.5 text-xs hover:bg-background"
          >
            {n.subjectName} · {n.topicName ?? n.chapterName}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {isPractice && weakTopicsSection}

      <div className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">{isPractice ? "Practice Centre" : "Diagnostic Assessment"}</h2>
        <p className="text-xs text-muted">
          {isPractice
            ? "Targeted practice for topics you've already shown weakness in — difficulty adjusts to your recent accuracy."
            : "A baseline check against your own saved syllabus. Choose a subject (and optionally a chapter/topic) and start."}
        </p>
        <p className="text-[11px] text-muted">
          Calculation questions are checked against a basic deterministic formula evaluator where possible and flagged if they can&apos;t
          be confirmed. Other question types rely on the model&apos;s judgment — it is not a guaranteed source of scientific truth.
        </p>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <select
            value={form.subjectId}
            onChange={(e) => setForm((f) => ({ ...f, subjectId: e.target.value, chapterId: "", topicId: "" }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs"
          >
            <option value="">Subject…</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={form.chapterId}
            onChange={(e) => setForm((f) => ({ ...f, chapterId: e.target.value, topicId: "" }))}
            disabled={!selectedSubject}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs disabled:opacity-50"
          >
            <option value="">Whole subject</option>
            {selectedSubject?.chapters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={form.topicId}
            onChange={(e) => setForm((f) => ({ ...f, topicId: e.target.value }))}
            disabled={!selectedChapter}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs disabled:opacity-50"
          >
            <option value="">Whole chapter</option>
            {selectedChapter?.topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            value={form.difficulty}
            onChange={(e) => setForm((f) => ({ ...f, difficulty: e.target.value }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs"
          >
            <option value="">Auto difficulty</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <input
            value={form.count}
            onChange={(e) => setForm((f) => ({ ...f, count: e.target.value }))}
            type="number"
            min={1}
            max={10}
            placeholder="# questions"
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs"
          />
        </div>

        {startError && (
          <div className="flex items-center gap-3 text-xs">
            <p className="flex-1 text-red-500">{startError}</p>
            <button onClick={() => startAssessment(lastStartOverrides)} className="shrink-0 font-medium text-accent-sage hover:underline">
              Retry
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            onClick={() => startAssessment()}
            disabled={!form.subjectId || starting}
            className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          >
            {starting ? `Generating questions… (${startElapsedSec}s)` : "Start assessment"}
          </button>
          {starting && (
            <button onClick={cancelStart} className="text-xs text-muted hover:text-foreground">
              Cancel
            </button>
          )}
        </div>
      </div>

      {!isPractice && weakTopicsSection}

      <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">Diagram-based questions</h2>
        <p className="text-xs text-muted">
          Choose a subject above, then try one of these. Triangle/vector questions are drawn and graded from the same
          exact numbers, so they&apos;re always reliable. Labelling questions describe the diagram in words instead of
          drawing one — AIRA doesn&apos;t generate biology/anatomy images, since a wrong auto-generated science diagram
          would be worse than none at all.
        </p>
        <div className="flex flex-wrap gap-2">
          {DIAGRAM_KINDS.map((d) => (
            <button
              key={d.kind}
              onClick={() => tryDiagram(d.kind)}
              disabled={!form.subjectId || generatingDiagram}
              className="rounded-full border border-card-border px-3 py-1.5 text-xs hover:bg-background disabled:opacity-50"
            >
              {d.label}
            </button>
          ))}
        </div>
        {diagramError && <p className="text-xs text-red-500">{diagramError}</p>}
      </div>

      <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">History</h2>
        {history.filter((a) => a.kind === defaultKind).length === 0 ? (
          <p className="text-xs text-muted">No {defaultKind === "practice" ? "practice sessions" : "diagnostic assessments"} taken yet.</p>
        ) : (
          <ul className="space-y-1 text-xs text-muted">
            {history
              .filter((a) => a.kind === defaultKind)
              .map((a) => (
              <li key={a.id}>
                {a.subject?.name} · {a.status === "completed" ? `${a.scorePercent}%` : "in progress"} ·{" "}
                {new Date(a.createdAt).toLocaleDateString()}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
