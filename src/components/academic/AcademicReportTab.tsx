"use client";

import { useEffect, useState } from "react";

type Report = {
  period: "week" | "month";
  rangeStart: string;
  rangeEnd: string;
  studyActivity: { sessionCount: number; totalMinutes: number };
  completedPractice: { count: number; avgScorePercent: number | null };
  subjectPerformance: { subjectId: number; subjectName: string; assessmentCount: number; avgScorePercent: number | null }[];
  mistakes: { made: number; resolved: number; stillUnresolved: number };
  weakTopics: { subjectName: string; chapterName: string; topicName: string | null }[];
  masteredTopics: { subjectName: string; chapterName: string; topicName: string | null }[];
  revisionActivity: { itemsCompleted: number; itemsTotal: number };
  improvement: { thisPeriodAvgScorePercent: number | null; previousPeriodAvgScorePercent: number | null; changePct: number | null };
  recommendedNextSteps: { reason: string }[];
};

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-card-border bg-background px-3 py-2">
      <p className="text-lg font-semibold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

export default function AcademicReportTab({ period }: { period: "week" | "month" }) {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/academic-report?period=${period}`)
      .then((r) => r.json())
      .then(setReport)
      .finally(() => setLoading(false));
  }, [period]);

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Building your {period}ly report…</div>;
  if (!report) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Couldn&apos;t load this report right now.</div>;

  const rangeLabel = `${new Date(report.rangeStart).toLocaleDateString()} – ${new Date(report.rangeEnd).toLocaleDateString()}`;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-card-border bg-card p-4 text-xs text-muted">
        {rangeLabel} · built entirely from your real saved records — a number that can&apos;t be computed yet (e.g. no completed
        assessments this period) is shown as &quot;—&quot;, never a guessed figure.
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatTile label="Study sessions logged" value={String(report.studyActivity.sessionCount)} />
        <StatTile label="Minutes studied" value={String(report.studyActivity.totalMinutes)} />
        <StatTile label="Practice completed" value={String(report.completedPractice.count)} />
        <StatTile label="Avg. score" value={report.completedPractice.avgScorePercent !== null ? `${report.completedPractice.avgScorePercent}%` : "—"} />
      </div>

      <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">Improvement vs. the previous {period}</h2>
        {report.improvement.changePct === null ? (
          <p className="text-xs text-muted">
            Not enough data to compare yet — needs completed practice in both this {period} and the previous one.
          </p>
        ) : (
          <p className="text-sm">
            Average score {report.improvement.changePct >= 0 ? "up" : "down"}{" "}
            <span className={report.improvement.changePct >= 0 ? "text-emerald-600" : "text-red-500"}>
              {Math.abs(report.improvement.changePct)} points
            </span>{" "}
            ({report.improvement.previousPeriodAvgScorePercent}% → {report.improvement.thisPeriodAvgScorePercent}%)
          </p>
        )}
      </div>

      {report.subjectPerformance.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
          <h2 className="text-sm font-medium">Subject-wise performance</h2>
          <div className="space-y-1.5">
            {report.subjectPerformance.map((s) => (
              <div key={s.subjectId} className="flex items-center justify-between rounded-lg border border-card-border bg-background px-3 py-2">
                <p className="text-sm">{s.subjectName}</p>
                <p className="text-xs text-muted">
                  {s.assessmentCount} assessment{s.assessmentCount === 1 ? "" : "s"} · {s.avgScorePercent !== null ? `${s.avgScorePercent}% avg` : "no score yet"}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
          <h2 className="text-sm font-medium">Mistakes</h2>
          <p className="text-xs text-muted">
            {report.mistakes.made} new this {period} · {report.mistakes.resolved} corrected this {period} ·{" "}
            {report.mistakes.stillUnresolved} unresolved overall
          </p>
        </div>
        <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
          <h2 className="text-sm font-medium">Revision activity</h2>
          <p className="text-xs text-muted">
            {report.revisionActivity.itemsCompleted} of {report.revisionActivity.itemsTotal} planned revision item
            {report.revisionActivity.itemsTotal === 1 ? "" : "s"} completed this {period}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
          <h2 className="text-sm font-medium">Weak topics (real evidence)</h2>
          {report.weakTopics.length === 0 ? (
            <p className="text-xs text-muted">None flagged — either doing well, or not enough assessment data yet.</p>
          ) : (
            <ul className="space-y-1 text-xs text-muted">
              {report.weakTopics.map((t, i) => (
                <li key={i}>
                  {t.subjectName} — {t.topicName ?? t.chapterName}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
          <h2 className="text-sm font-medium">Mastered topics (repeated strong evidence)</h2>
          {report.masteredTopics.length === 0 ? (
            <p className="text-xs text-muted">None yet — mastery requires repeated strong results, not a single good attempt.</p>
          ) : (
            <ul className="space-y-1 text-xs text-muted">
              {report.masteredTopics.map((t, i) => (
                <li key={i}>
                  {t.subjectName} — {t.topicName ?? t.chapterName}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">Recommended next steps</h2>
        {report.recommendedNextSteps.length === 0 ? (
          <p className="text-xs text-muted">Nothing specific to recommend yet — add a syllabus and take a diagnostic assessment first.</p>
        ) : (
          <ul className="space-y-1.5 text-xs text-muted">
            {report.recommendedNextSteps.map((r, i) => (
              <li key={i} className="rounded-lg border border-card-border bg-background px-3 py-2">
                {r.reason}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
