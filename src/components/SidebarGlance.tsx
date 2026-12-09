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

// Subtle decorative accent for the sidebar's own green surface — distinct,
// lighter-contrast palette from BotanicalAccent (which is tuned for the ivory
// card surfaces), so it stays visible-but-quiet against the sage background.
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
      <path d="M8 64C28 48 34 30 28 12C44 24 58 20 64 6" stroke="var(--sidebar-foreground)" strokeWidth="1.2" strokeLinecap="round" opacity="0.14" />
      <ellipse cx="27" cy="13" rx="6" ry="3.4" fill="var(--sidebar-foreground)" opacity="0.1" transform="rotate(35 27 13)" />
      <ellipse cx="14" cy="45" rx="5.5" ry="3" fill="var(--sidebar-foreground)" opacity="0.1" transform="rotate(-20 14 45)" />
    </svg>
  );
}
