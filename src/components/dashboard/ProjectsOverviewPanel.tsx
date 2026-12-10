"use client";

import { useEffect, useState } from "react";
import DashboardCard, { LinkOut } from "./DashboardCard";

type Summary = {
  activeCount: number;
  pendingTaskCount: number;
  blockedProjectCount: number;
  staleProjectCount: number;
  upcomingMilestones: { id: number; title: string; projectName: string; targetDate: string | null }[];
  recentlyUpdated: { id: number; name: string; daysSinceActivity: number; progress: { percent: number | null } }[];
  recommendations: { projectName: string; taskTitle: string; reason: string }[];
};

export default function ProjectsOverviewPanel({ onOpen }: { onOpen: () => void }) {
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    fetch("/api/projects/dashboard-summary").then((r) => r.json()).then(setSummary).catch(() => {});
  }, []);

  if (!summary) return null;
  if (summary.activeCount === 0) {
    return (
      <DashboardCard title="Projects" action={<LinkOut onClick={onOpen}>Open Project Mentor</LinkOut>}>
        <p className="text-sm text-text-secondary">No active projects yet — start one in Project Mentor, or tell AIRA in chat what you want to build.</p>
      </DashboardCard>
    );
  }

  return (
    <DashboardCard title="Projects" action={<LinkOut onClick={onOpen}>Open Project Mentor</LinkOut>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-background px-2 py-2">
            <p className="text-lg font-semibold text-foreground">{summary.activeCount}</p>
            <p className="text-[10px] text-text-muted">Active</p>
          </div>
          <div className="rounded-lg bg-background px-2 py-2">
            <p className="text-lg font-semibold text-foreground">{summary.pendingTaskCount}</p>
            <p className="text-[10px] text-text-muted">Pending Tasks</p>
          </div>
          <div className="rounded-lg bg-background px-2 py-2">
            <p className={`text-lg font-semibold ${summary.blockedProjectCount > 0 ? "text-muted-purple" : "text-foreground"}`}>{summary.blockedProjectCount}</p>
            <p className="text-[10px] text-text-muted">Blocked</p>
          </div>
        </div>

        {summary.upcomingMilestones.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Upcoming Milestones</p>
            <ul className="mt-1.5 space-y-1">
              {summary.upcomingMilestones.map((m) => (
                <li key={m.id} className="text-xs text-text-body">
                  {m.title} <span className="text-text-muted">({m.projectName}{m.targetDate ? ` · ${m.targetDate.slice(0, 10)}` : ""})</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {summary.recommendations.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Recommended Next</p>
            <ul className="mt-1.5 space-y-1">
              {summary.recommendations.map((r, i) => (
                <li key={i} className="text-xs text-text-body">
                  {r.taskTitle} <span className="text-text-muted">({r.projectName})</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {summary.staleProjectCount > 0 && (
          <p className="text-xs text-muted-gold">{summary.staleProjectCount} active project{summary.staleProjectCount === 1 ? "" : "s"} with no recent activity.</p>
        )}
      </div>
    </DashboardCard>
  );
}
