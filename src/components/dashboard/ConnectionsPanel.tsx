"use client";

import { useEffect, useState } from "react";
import DashboardCard from "./DashboardCard";

type GraphNode = { type: string; id: number; label: string };
type GraphEdge = {
  id: number;
  source: GraphNode;
  target: GraphNode;
  relation: string;
  reason: string | null;
  confidence: number | null;
  linkSource: "user_explicit" | "ai_inferred";
  status: "active" | "confirmed" | "rejected";
};

const TYPE_LABEL: Record<string, string> = {
  goal: "Goal",
  subject: "Subject",
  topic: "Topic",
  memory: "Memory",
  task: "Task",
  milestone: "Milestone",
  interest: "Interest",
  project: "Project",
  project_milestone: "Project Milestone",
  project_task: "Project Task",
  decision: "Decision",
  skill: "Skill",
};

// A small, honest "how this connects" panel — every row here is either
// something the user stated or a real text match found by a deterministic
// pass (see src/lib/intelligenceGraph.ts), never an AI guess shown as fact.
export default function ConnectionsPanel() {
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [loading, setLoading] = useState(true);

  function refresh() {
    fetch("/api/intelligence-graph")
      .then((r) => r.json())
      .then((d) => setEdges(d.edges ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    // Refresh the deterministic suggestions once per mount, then load the graph.
    fetch("/api/intelligence-graph/infer", { method: "POST" })
      .catch(() => {})
      .finally(refresh);
  }, []);

  async function respond(id: number, action: "confirm" | "reject") {
    setEdges((prev) => prev.filter((e) => e.id !== id));
    await fetch(`/api/intelligence-graph/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }).catch(() => {});
  }

  if (loading) return null;
  if (edges.length === 0) return null;

  return (
    <DashboardCard title="How This Connects">
      <ul className="space-y-2">
        {edges.slice(0, 6).map((e) => (
          <li key={e.id} className="rounded-[10px] border border-card-border bg-background px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm text-text-body">
                <span className="text-text-secondary">{TYPE_LABEL[e.source.type] ?? e.source.type}</span>{" "}
                <span className="font-medium text-foreground">{e.source.label}</span>
                <span className="mx-1.5 text-text-muted">↔</span>
                <span className="text-text-secondary">{TYPE_LABEL[e.target.type] ?? e.target.type}</span>{" "}
                <span className="font-medium text-foreground">{e.target.label}</span>
              </span>
              {e.status !== "active" && (
                <span className="shrink-0 rounded-full bg-light-sage px-2 py-0.5 text-[10px] font-medium text-deep-sage">Confirmed</span>
              )}
            </div>
            {e.reason && <p className="mt-0.5 text-xs text-text-secondary">{e.reason}</p>}
            {e.status === "active" && (
              <div className="mt-1.5 flex gap-2">
                <button onClick={() => respond(e.id, "confirm")} className="rounded-full border border-card-border px-2.5 py-1 text-xs hover:text-foreground">
                  Confirm
                </button>
                <button onClick={() => respond(e.id, "reject")} className="rounded-full border border-card-border px-2.5 py-1 text-xs text-text-secondary hover:text-red-500">
                  Not relevant
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </DashboardCard>
  );
}
