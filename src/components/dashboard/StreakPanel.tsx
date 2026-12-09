"use client";

import { useEffect, useState } from "react";
import DashboardCard from "./DashboardCard";

type StreakSummary = {
  currentStreak: number;
  longestStreak: number;
  todayActive: boolean;
  weekly: { dateKey: string; active: boolean }[];
  recent: { dateKey: string; source: string }[];
};

const SOURCE_LABEL: Record<string, string> = {
  task: "Completed a task",
  study_log: "Logged a study session",
  milestone: "Completed a milestone",
  assessment: "Finished an assessment",
};

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

export default function StreakPanel() {
  const [summary, setSummary] = useState<StreakSummary | null>(null);

  useEffect(() => {
    fetch("/api/streaks")
      .then((r) => r.json())
      .then(setSummary)
      .catch(() => {});
  }, []);

  if (!summary) return null;

  return (
    <DashboardCard title="Daily Streak">
      <div className="flex flex-wrap items-center gap-6">
        <div>
          <p className="font-[family-name:var(--font-fraunces)] text-3xl italic text-foreground">
            {summary.currentStreak} <span className="text-base not-italic text-text-secondary">day{summary.currentStreak === 1 ? "" : "s"}</span>
          </p>
          <p className="text-xs text-text-secondary">
            {summary.todayActive ? "You've kept it going today ✓" : "Not yet today — do something qualifying to keep it alive."}
          </p>
        </div>
        <div className="border-l border-card-border pl-6">
          <p className="text-lg font-semibold text-foreground">{summary.longestStreak}</p>
          <p className="text-xs text-text-secondary">Longest streak</p>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-1.5">
        {summary.weekly.map((day, i) => {
          const d = new Date(day.dateKey + "T00:00:00");
          return (
            <div key={day.dateKey} className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-text-secondary">{WEEKDAY_LETTERS[d.getDay()] ?? WEEKDAY_LETTERS[i % 7]}</span>
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] ${
                  day.active ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "bg-light-sage text-text-secondary"
                }`}
              >
                {day.active ? "✓" : ""}
              </span>
            </div>
          );
        })}
      </div>

      {summary.recent.length > 0 && (
        <div className="mt-4 border-t border-card-border pt-3">
          <p className="text-[11px] uppercase tracking-wide text-text-secondary">Recent activity</p>
          <ul className="mt-1.5 space-y-1">
            {summary.recent.slice(0, 5).map((r) => (
              <li key={r.dateKey} className="flex items-center justify-between text-xs text-text-secondary">
                <span>{SOURCE_LABEL[r.source] ?? "Qualifying activity"}</span>
                <span>{new Date(r.dateKey + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DashboardCard>
  );
}
