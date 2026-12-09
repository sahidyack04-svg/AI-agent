"use client";

import { useEffect, useState } from "react";
import DashboardCard, { LinkOut } from "./DashboardCard";

type LeaderboardRow = { displayName: string; points: number; currentStreak: number; isSelf: boolean };
type LeaderboardResponse = { period: string; optedIn: boolean; rows: LeaderboardRow[] };

export default function LeaderboardPreviewPanel({ onOpen }: { onOpen: () => void }) {
  const [data, setData] = useState<LeaderboardResponse | null>(null);

  useEffect(() => {
    fetch("/api/leaderboard?period=weekly")
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});
  }, []);

  if (!data) return null;

  return (
    <DashboardCard title="Leaderboard — This Week" action={<LinkOut onClick={onOpen}>View all</LinkOut>}>
      {!data.optedIn && (
        <p className="mb-2 text-xs text-text-secondary">
          You&apos;re not on the shared leaderboard yet — turn it on in Settings to appear here. Your personal streak works either way.
        </p>
      )}
      {data.rows.length === 0 ? (
        <p className="text-sm text-text-secondary">Not enough members have opted in yet to show a leaderboard.</p>
      ) : (
        <ol className="space-y-1.5">
          {data.rows.slice(0, 5).map((row, i) => (
            <li
              key={`${row.displayName}-${i}`}
              className={`flex items-center justify-between rounded-[10px] px-2.5 py-1.5 text-sm ${row.isSelf ? "bg-light-sage" : ""}`}
            >
              <span className="flex items-center gap-2">
                <span className="w-4 text-xs text-text-secondary">{i + 1}</span>
                <span className="text-foreground">{row.displayName}</span>
                {row.currentStreak > 0 && <span className="text-xs text-text-secondary">{row.currentStreak}-day streak</span>}
              </span>
              <span className="font-medium text-deep-sage">{row.points} pts</span>
            </li>
          ))}
        </ol>
      )}
    </DashboardCard>
  );
}
