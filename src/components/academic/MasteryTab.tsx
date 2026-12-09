"use client";

import { useEffect, useState } from "react";

type MasteryStatus = "not_started" | "learning" | "practising" | "needs_revision" | "developing" | "mastered";

type MasteryNode = {
  subjectId: number;
  subjectName: string;
  chapterId: number;
  chapterName: string;
  topicId: number | null;
  topicName: string | null;
  status: MasteryStatus;
  accuracy: number | null;
  attempts: number;
  testScoreAvg: number | null;
  testScoreCount: number;
  engagementStatus: string;
};

const STATUS_STYLE: Record<MasteryStatus, string> = {
  not_started: "bg-background text-muted",
  learning: "bg-sky-500/10 text-sky-600",
  practising: "bg-amber-500/10 text-amber-600",
  needs_revision: "bg-red-500/10 text-red-500",
  developing: "bg-indigo-500/10 text-indigo-600",
  mastered: "bg-emerald-500/10 text-emerald-600",
};
const STATUS_LABEL: Record<MasteryStatus, string> = {
  not_started: "Not Started",
  learning: "Learning",
  practising: "Practising",
  needs_revision: "Needs Revision",
  developing: "Developing",
  mastered: "Mastered",
};

function NodeRow({ node }: { node: MasteryNode }) {
  const evidenceBits: string[] = [];
  if (node.attempts > 0) evidenceBits.push(`${Math.round((node.accuracy ?? 0) * 100)}% on ${node.attempts} practice question${node.attempts === 1 ? "" : "s"}`);
  if (node.testScoreCount > 0) evidenceBits.push(`${Math.round((node.testScoreAvg ?? 0) * 100)}% avg across ${node.testScoreCount} recorded test${node.testScoreCount === 1 ? "" : "s"}`);

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-card-border bg-background px-3 py-2">
      <div>
        <p className="text-sm">{node.topicName ?? node.chapterName}</p>
        <p className="text-xs text-muted">{evidenceBits.length > 0 ? evidenceBits.join(" · ") : "No assessment or test evidence yet"}</p>
      </div>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLE[node.status]}`}>
        {STATUS_LABEL[node.status]}
      </span>
    </div>
  );
}

export default function MasteryTab() {
  const [nodes, setNodes] = useState<MasteryNode[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/mastery")
      .then((r) => r.json())
      .then(setNodes)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading topic mastery…</div>;

  if (nodes.length === 0) {
    return (
      <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">
        No chapters or topics saved yet — add your syllabus first.
      </div>
    );
  }

  const bySubject = new Map<string, MasteryNode[]>();
  for (const n of nodes) {
    if (!bySubject.has(n.subjectName)) bySubject.set(n.subjectName, []);
    bySubject.get(n.subjectName)!.push(n);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-card-border bg-card p-4 text-xs text-muted">
        Mastery is earned, not assumed — &quot;Mastered&quot; requires repeated strong evidence (several practice attempts or
        recorded test scores), not a single good result. Marking a chapter &quot;complete&quot; with no assessment evidence shows
        as &quot;Learning&quot;, not &quot;Mastered&quot;.
      </div>
      {[...bySubject.entries()].map(([subject, subjectNodes]) => (
        <div key={subject} className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
          <h2 className="text-sm font-medium">{subject}</h2>
          <div className="space-y-1.5">
            {subjectNodes.map((n) => (
              <NodeRow key={`${n.chapterId}-${n.topicId ?? "c"}`} node={n} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
