"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/hooks/useSettings";

type LeaderboardRow = { displayName: string; points: number; currentStreak: number; isSelf: boolean };
type LeaderboardResponse = { period: string; optedIn: boolean; rows: LeaderboardRow[] };

const PERIODS: { id: "weekly" | "monthly" | "all_time"; label: string }[] = [
  { id: "weekly", label: "This Week" },
  { id: "monthly", label: "This Month" },
  { id: "all_time", label: "All Time" },
];

export default function LeaderboardPanel() {
  const { settings, update } = useSettings();
  const [period, setPeriod] = useState<"weekly" | "monthly" | "all_time">("weekly");
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/leaderboard?period=${period}`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [period]);

  return (
    <div className="space-y-5 rounded-2xl border border-card-border bg-card p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">
          Points come only from genuine completed activity — tasks, study sessions, learning activities and goals — never from
          private chat content or academic details.
        </p>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg border border-card-border bg-background p-3">
        <div>
          <p className="text-sm">Appear on the shared leaderboard</p>
          <p className="text-xs text-muted">Off by default. Your personal streak and dashboard work either way.</p>
        </div>
        <button
          onClick={() => update({ leaderboardOptIn: !settings.leaderboardOptIn })}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
            settings.leaderboardOptIn ? "bg-gradient-to-r from-accent-sage to-accent-lavender" : "bg-card-border"
          }`}
        >
          <span
            className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
            style={{ transform: settings.leaderboardOptIn ? "translateX(22px)" : "translateX(2px)" }}
          />
        </button>
      </div>

      <div className="flex gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            onClick={() => setPeriod(p.id)}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
              period === p.id ? "border-accent-sage bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "border-card-border text-muted hover:text-foreground"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : !data || data.rows.length === 0 ? (
        <p className="text-sm text-muted">
          Not enough members have opted in yet to show a leaderboard for this period. Be the first — turn on the toggle above.
        </p>
      ) : (
        <ol className="space-y-1.5">
          {data.rows.map((row, i) => (
            <li
              key={`${row.displayName}-${i}`}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${row.isSelf ? "bg-light-sage" : "bg-background"}`}
            >
              <span className="flex items-center gap-3">
                <span className="w-5 text-xs text-muted">{i + 1}</span>
                <span className="text-foreground">
                  {row.displayName}
                  {row.isSelf ? " (you)" : ""}
                </span>
                {row.currentStreak > 0 && <span className="text-xs text-muted">{row.currentStreak}-day streak</span>}
              </span>
              <span className="font-medium text-deep-sage">{row.points} pts</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
