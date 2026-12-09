"use client";

import { useEffect, useState } from "react";

type WeaknessNode = {
  subjectId: number;
  subjectName: string;
  chapterId: number;
  chapterName: string;
  topicId: number | null;
  topicName: string | null;
  status: "weak" | "strong" | "insufficient_data";
  accuracy: number | null;
  attempts: number;
  testScoreAvg: number | null;
  testScoreCount: number;
};

const STATUS_STYLE: Record<WeaknessNode["status"], string> = {
  weak: "bg-red-500/10 text-red-500",
  strong: "bg-emerald-500/10 text-emerald-600",
  insufficient_data: "bg-background text-muted",
};
const STATUS_LABEL: Record<WeaknessNode["status"], string> = {
  weak: "Weak",
  strong: "Strong",
  insufficient_data: "Not enough data",
};

function NodeRow({ node }: { node: WeaknessNode }) {
  const evidenceBits: string[] = [];
  if (node.attempts > 0) evidenceBits.push(`${Math.round((node.accuracy ?? 0) * 100)}% on ${node.attempts} practice question${node.attempts === 1 ? "" : "s"}`);
  if (node.testScoreCount > 0) evidenceBits.push(`${Math.round((node.testScoreAvg ?? 0) * 100)}% avg across ${node.testScoreCount} recorded test${node.testScoreCount === 1 ? "" : "s"}`);

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-card-border bg-background px-3 py-2">
      <div>
        <p className="text-sm">{node.topicName ?? node.chapterName}</p>
        <p className="text-xs text-muted">{evidenceBits.length > 0 ? evidenceBits.join(" · ") : "No assessments or test scores recorded yet"}</p>
      </div>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLE[node.status]}`}>
        {STATUS_LABEL[node.status]}
      </span>
    </div>
  );
}

export default function WeaknessTab() {
  const [nodes, setNodes] = useState<WeaknessNode[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/weakness")
      .then((r) => r.json())
      .then(setNodes)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading weakness analysis…</div>;

  if (nodes.length === 0) {
    return (
      <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">
        No chapters or topics saved yet — add your syllabus first, then take a diagnostic assessment to see this fill in.
      </div>
    );
  }

  const bySubject = new Map<string, WeaknessNode[]>();
  for (const n of nodes) {
    if (!bySubject.has(n.subjectName)) bySubject.set(n.subjectName, []);
    bySubject.get(n.subjectName)!.push(n);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-card-border bg-card p-4 text-xs text-muted">
        Based on real evidence only — a topic is only ever marked &quot;Weak&quot; or &quot;Strong&quot; once there&apos;s enough practice
        or test data behind it. Everything else is honestly labeled &quot;Not enough data&quot; rather than guessed.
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
