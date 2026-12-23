"use client";

import { useEffect, useState } from "react";

type DailyTask = { status: string };

/**
 * Fills the sidebar's otherwise-empty space below the nav with a small,
 * honest "today at a glance" widget — real task completion and reading
 * streak when there's real data, or a single meaningful call-to-action when
 * there isn't. Never fabricates activity to avoid looking blank.
 */
export default function SidebarGlance({ onOpenDashboard }: { onOpenDashboard: () => void }) {
  const [tasks, setTasks] = useState<DailyTask[] | null>(null);
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    fetch("/api/daily-tasks").then((r) => r.json()).then(setTasks).catch(() => setTasks([]));
    fetch("/api/reading/streak").then((r) => r.json()).then((d) => setStreak(d.streak ?? 0)).catch(() => {});
  }, []);

  if (tasks === null) return null;

  const completed = tasks.filter((t) => t.status === "completed").length;
  const pct = tasks.length === 0 ? 0 : Math.round((completed / tasks.length) * 100);
  const hasActivity = tasks.length > 0 || streak > 0;

  return (
    <div className="relative mx-1 overflow-hidden rounded-xl bg-sidebar-elevated px-3 py-3.5">
      <LeafAccent />
      {hasActivity ? (
        <div className="relative space-y-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-sidebar-muted">Today at a glance</p>
          {tasks.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-sidebar-foreground/90">
                <span>Tasks</span>
                <span>{completed}/{tasks.length}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-black/10">
                <div className="h-full rounded-full bg-sidebar-active" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}
          {streak > 0 && (
            <p className="text-[11px] text-sidebar-foreground/90">
              🔥 {streak}-day reading streak
            </p>
          )}
        </div>
      ) : (
        <div className="relative space-y-2">
          <p className="text-xs font-medium text-sidebar-foreground/90">Your next achievement starts here.</p>
          <button
            onClick={onOpenDashboard}
            className="rounded-full bg-sidebar-active px-3 py-1 text-[11px] font-medium text-sidebar-active-foreground"
          >
            Plan your day
          </button>
        </div>
      )}
    </div>
  );
}

// Subtle decorative accent for the sidebar's own glass surface — a faint
// orbit arc with two star points, tied to --sidebar-foreground so it stays
// visible-but-quiet against the midnight-purple background in any theme.
function LeafAccent() {
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute -right-3 -top-3 opacity-80"
      width="72"
      height="72"
      viewBox="0 0 72 72"
      fill="none"
    >
      <path d="M8 58A46 46 0 0 0 58 10" stroke="var(--sidebar-foreground)" strokeWidth="1.1" strokeLinecap="round" opacity="0.14" />
      <circle cx="8" cy="58" r="2.4" fill="var(--sidebar-foreground)" opacity="0.16" />
      <circle cx="58" cy="10" r="2" fill="var(--sidebar-foreground)" opacity="0.14" />
    </svg>
  );
}
