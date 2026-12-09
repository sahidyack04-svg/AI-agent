"use client";

import { useEffect, useMemo, useState } from "react";

type Chapter = { id: number; name: string; topics: { id: number; name: string }[] };
type Subject = { id: number; name: string; chapters: Chapter[] };
type Term = { id: number; name: string };

type SeriesPoint = { date: string; scorePercent: number };
type Series = { subjectId: number; subjectName: string; kind: string; points: SeriesPoint[]; insufficientData: boolean };

type WeaknessNode = {
  subjectId: number;
  subjectName: string;
  chapterId: number;
  chapterName: string;
  topicId: number | null;
  topicName: string | null;
  status: string;
  accuracy: number | null;
  attempts: number;
  testScoreAvg: number | null;
  testScoreCount: number;
};

type ProgressPayload = {
  overall: {
    totalChapters: number;
    completedChapters: number;
    totalTopics: number;
    completedTopics: number;
    syllabusCompletionPct: number | null;
    avgScorePercent: number | null;
    practiceAccuracy: number | null;
  };
  bySubject: Array<{
    subjectId: number;
    subjectName: string;
    totalChapters: number;
    completedChapters: number;
    syllabusCompletionPct: number | null;
    assessmentCount: number;
    avgScorePercent: number | null;
    practiceAccuracy: number | null;
  }>;
  scoresOverTime: Series[];
  strongestTopics: WeaknessNode[];
  weakestTopics: WeaknessNode[];
  recentActivity: Array<{ type: string; date: string; label: string; detail: string }>;
  upcomingExams: Array<{ termId: number; termName: string; examDate: string; totalChapters: number; completedChapters: number; syllabusCompletionPct: number | null }>;
};

const SERIES_COLORS = [
  "var(--chart-series-1)",
  "var(--chart-series-2)",
  "var(--chart-series-3)",
  "var(--chart-series-4)",
  "var(--chart-series-5)",
  "var(--chart-series-6)",
  "var(--chart-series-7)",
  "var(--chart-series-8)",
];

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-card-border bg-background p-3 text-center">
      <p className="text-lg font-semibold">{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  );
}

function ScoresChart({ series }: { series: Series[] }) {
  const [hover, setHover] = useState<{ seriesIdx: number; pointIdx: number } | null>(null);

  const eligible = series.filter((s) => !s.insufficientData);
  const excluded = series.filter((s) => s.insufficientData);

  if (eligible.length === 0) {
    return (
      <div className="rounded-xl border border-card-border bg-background p-4 text-xs text-muted">
        Not enough comparable assessments yet to show a trend — take at least 2 assessments in the same subject and mode to see one
        here.
        {excluded.length > 0 && (
          <p className="mt-1">({excluded.map((s) => `${s.subjectName} (${s.kind})`).join(", ")} only has one data point so far.)</p>
        )}
      </div>
    );
  }

  const allPoints = eligible.flatMap((s) => s.points);
  const minDate = Math.min(...allPoints.map((p) => new Date(p.date).getTime()));
  const maxDate = Math.max(...allPoints.map((p) => new Date(p.date).getTime()));
  const dateRange = Math.max(1, maxDate - minDate);

  const width = 640;
  const height = 220;
  const padL = 36;
  const padB = 24;
  const padT = 12;
  const padR = 12;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const x = (d: string) => padL + ((new Date(d).getTime() - minDate) / dateRange) * plotW;
  const y = (v: number) => padT + (1 - v / 100) * plotH;

  return (
    <div className="space-y-2">
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ minWidth: 320 }}>
          {[0, 25, 50, 75, 100].map((g) => (
            <g key={g}>
              <line x1={padL} x2={width - padR} y1={y(g)} y2={y(g)} stroke="var(--card-border)" strokeWidth={1} />
              <text x={padL - 6} y={y(g) + 3} textAnchor="end" fontSize={9} fill="var(--muted)">
                {g}
              </text>
            </g>
          ))}
          {eligible.map((s, si) => {
            const color = SERIES_COLORS[si % SERIES_COLORS.length];
            const pts = s.points.map((p) => `${x(p.date)},${y(p.scorePercent)}`).join(" ");
            return (
              <g key={`${s.subjectId}-${s.kind}`}>
                <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />
                {s.points.map((p, pi) => (
                  <circle
                    key={pi}
                    cx={x(p.date)}
                    cy={y(p.scorePercent)}
                    r={hover?.seriesIdx === si && hover.pointIdx === pi ? 6 : 4}
                    fill={color}
                    stroke="var(--background)"
                    strokeWidth={1.5}
                    onMouseEnter={() => setHover({ seriesIdx: si, pointIdx: pi })}
                    onMouseLeave={() => setHover(null)}
                  />
                ))}
              </g>
            );
          })}
        </svg>
      </div>

      {hover && (
        <p className="text-xs text-muted">
          {eligible[hover.seriesIdx].subjectName} ({eligible[hover.seriesIdx].kind}) —{" "}
          {new Date(eligible[hover.seriesIdx].points[hover.pointIdx].date).toLocaleDateString()}:{" "}
          {eligible[hover.seriesIdx].points[hover.pointIdx].scorePercent}%
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {eligible.map((s, si) => (
          <span key={`${s.subjectId}-${s.kind}`} className="flex items-center gap-1.5 text-[11px] text-muted">
            <span className="h-2 w-2 rounded-full" style={{ background: SERIES_COLORS[si % SERIES_COLORS.length] }} />
            {s.subjectName} ({s.kind})
          </span>
        ))}
      </div>
      {excluded.length > 0 && (
        <p className="text-[11px] text-muted">
          Not shown (only one data point so far): {excluded.map((s) => `${s.subjectName} (${s.kind})`).join(", ")}
        </p>
      )}
    </div>
  );
}

export default function ProgressTab() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [data, setData] = useState<ProgressPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ subjectId: "", termId: "", chapterId: "", topicId: "", kind: "", from: "", to: "" });

  useEffect(() => {
    Promise.all([fetch("/api/subjects").then((r) => r.json()), fetch("/api/terms").then((r) => r.json())]).then(([subs, trms]) => {
      setSubjects(subs);
      setTerms(trms);
    });
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (filters.subjectId) params.set("subjectId", filters.subjectId);
    if (filters.termId) params.set("termId", filters.termId);
    if (filters.chapterId) params.set("chapterId", filters.chapterId);
    if (filters.topicId) params.set("topicId", filters.topicId);
    if (filters.kind) params.set("kind", filters.kind);
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
    setLoading(true);
    fetch(`/api/progress?${params.toString()}`)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [filters]);

  const selectedSubject = useMemo(() => subjects.find((s) => s.id === Number(filters.subjectId)), [subjects, filters.subjectId]);
  const selectedChapter = useMemo(
    () => selectedSubject?.chapters.find((c) => c.id === Number(filters.chapterId)),
    [selectedSubject, filters.chapterId],
  );

  if (loading && !data) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading progress…</div>;
  if (!data) return null;

  const hasAnySyllabus = subjects.some((s) => s.chapters.length > 0);

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">Progress Over Time</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          <select
            value={filters.subjectId}
            onChange={(e) => setFilters((f) => ({ ...f, subjectId: e.target.value, chapterId: "", topicId: "" }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs"
          >
            <option value="">All subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={filters.chapterId}
            onChange={(e) => setFilters((f) => ({ ...f, chapterId: e.target.value, topicId: "" }))}
            disabled={!selectedSubject}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs disabled:opacity-50"
          >
            <option value="">All chapters</option>
            {selectedSubject?.chapters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={filters.topicId}
            onChange={(e) => setFilters((f) => ({ ...f, topicId: e.target.value }))}
            disabled={!selectedChapter}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs disabled:opacity-50"
          >
            <option value="">All topics</option>
            {selectedChapter?.topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            value={filters.termId}
            onChange={(e) => setFilters((f) => ({ ...f, termId: e.target.value }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs"
          >
            <option value="">All terms</option>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            value={filters.kind}
            onChange={(e) => setFilters((f) => ({ ...f, kind: e.target.value }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs"
          >
            <option value="">All assessment types</option>
            <option value="diagnostic">Diagnostic</option>
            <option value="practice">Practice</option>
          </select>
          <input
            type="date"
            value={filters.from}
            onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs"
          />
          <input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs"
          />
        </div>
      </div>

      {!hasAnySyllabus ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">
          Add your syllabus first — progress tracking needs real chapters and topics to measure against.
        </div>
      ) : (
        <>
          <div className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <StatTile label="Syllabus completion" value={data.overall.syllabusCompletionPct !== null ? `${data.overall.syllabusCompletionPct}%` : "—"} />
              <StatTile label="Avg. assessment score" value={data.overall.avgScorePercent !== null ? `${data.overall.avgScorePercent}%` : "Insufficient data"} />
              <StatTile label="Practice accuracy" value={data.overall.practiceAccuracy !== null ? `${data.overall.practiceAccuracy}%` : "Insufficient data"} />
              <StatTile label="Chapters completed" value={`${data.overall.completedChapters}/${data.overall.totalChapters}`} />
            </div>
            <p className="text-[11px] text-muted">
              Syllabus completion tracks chapter/topic progress; score and accuracy track assessment performance — kept separate on
              purpose, since finishing a chapter and understanding it aren&apos;t the same thing.
            </p>
          </div>

          <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
            <h3 className="text-sm font-medium">Subjects</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {data.bySubject.map((s) => (
                <div key={s.subjectId} className="rounded-xl border border-card-border bg-background p-3">
                  <p className="text-sm font-medium">{s.subjectName}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-card">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-accent-sage to-accent-lavender"
                        style={{ width: `${s.syllabusCompletionPct ?? 0}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-muted">{s.syllabusCompletionPct ?? 0}% syllabus</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted">
                    {s.assessmentCount} assessment{s.assessmentCount === 1 ? "" : "s"} ·{" "}
                    {s.avgScorePercent !== null ? `${s.avgScorePercent}% avg score` : "no scored assessments yet"}
                    {s.practiceAccuracy !== null ? ` · ${s.practiceAccuracy}% practice accuracy` : ""}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
            <h3 className="text-sm font-medium">Assessment scores over time</h3>
            <ScoresChart series={data.scoresOverTime} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
              <h3 className="text-sm font-medium">Strongest topics</h3>
              {data.strongestTopics.length === 0 ? (
                <p className="text-xs text-muted">Not enough evidence yet.</p>
              ) : (
                <ul className="space-y-1 text-xs">
                  {data.strongestTopics.map((n) => (
                    <li key={`${n.chapterId}-${n.topicId}`} className="text-muted">
                      <span className="text-foreground">{n.subjectName}</span> — {n.topicName ?? n.chapterName}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
              <h3 className="text-sm font-medium">Topics needing attention</h3>
              {data.weakestTopics.length === 0 ? (
                <p className="text-xs text-muted">Not enough evidence yet.</p>
              ) : (
                <ul className="space-y-1 text-xs">
                  {data.weakestTopics.map((n) => (
                    <li key={`${n.chapterId}-${n.topicId}`} className="text-muted">
                      <span className="text-foreground">{n.subjectName}</span> — {n.topicName ?? n.chapterName}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
              <h3 className="text-sm font-medium">Recent activity</h3>
              {data.recentActivity.length === 0 ? (
                <p className="text-xs text-muted">No recent activity yet.</p>
              ) : (
                <ul className="space-y-1 text-xs text-muted">
                  {data.recentActivity.map((a, i) => (
                    <li key={i}>
                      {a.label} — {a.detail} · {new Date(a.date).toLocaleDateString()}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
              <h3 className="text-sm font-medium">Upcoming examinations</h3>
              {data.upcomingExams.length === 0 ? (
                <p className="text-xs text-muted">No upcoming exam dates saved.</p>
              ) : (
                <div className="space-y-2">
                  {data.upcomingExams.map((e) => (
                    <div key={e.termId} className="text-xs">
                      <p className="text-foreground">
                        {e.termName} — {new Date(e.examDate).toLocaleDateString()}
                      </p>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-background">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-accent-sage to-accent-lavender"
                          style={{ width: `${e.syllabusCompletionPct ?? 0}%` }}
                        />
                      </div>
                      <p className="mt-0.5 text-muted">{e.syllabusCompletionPct ?? 0}% syllabus ready ({e.completedChapters}/{e.totalChapters} chapters)</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
