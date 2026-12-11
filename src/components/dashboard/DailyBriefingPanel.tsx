"use client";

import { useEffect, useState } from "react";

type Briefing = {
  sections: string[];
  priorities?: { id: number; title: string; priority: string }[];
  deadlines?: { tasks: unknown[]; reminders: unknown[]; goals: { title: string; targetDate: string | null }[]; milestones: { title: string; targetDate: string | null }[] };
  weather?: { temperatureC: number; conditions: string } | null;
  locationLabel?: string | null;
  recommendation?: { type: string; text: string } | null;
};

export default function DailyBriefingPanel() {
  const [briefing, setBriefing] = useState<Briefing | null>(null);

  useEffect(() => {
    fetch("/api/briefing").then((r) => r.json()).then(setBriefing).catch(() => {});
  }, []);

  if (!briefing) return null;

  const nearestDeadline = [
    ...(briefing.deadlines?.goals.map((g) => ({ label: g.title, date: g.targetDate })) ?? []),
    ...(briefing.deadlines?.milestones.map((m) => ({ label: m.title, date: m.targetDate })) ?? []),
  ].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))[0];

  const hasContent = (briefing.priorities?.length ?? 0) > 0 || nearestDeadline || briefing.weather || briefing.recommendation;
  if (!hasContent) return null;

  return (
    <div className="rounded-2xl border border-card-border bg-card p-6">
      <h2 className="font-serif text-lg italic text-foreground">Today&apos;s Briefing</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {briefing.priorities && briefing.priorities.length > 0 && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-purple">Top Priorities</p>
            <ul className="mt-1 space-y-0.5">
              {briefing.priorities.slice(0, 3).map((t) => (
                <li key={t.id} className="truncate text-sm text-text-body">{t.title}</li>
              ))}
            </ul>
          </div>
        )}
        {nearestDeadline && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-purple">Nearest Deadline</p>
            <p className="mt-1 text-sm text-text-body">
              {nearestDeadline.label} {nearestDeadline.date && <span className="text-text-muted">({nearestDeadline.date})</span>}
            </p>
          </div>
        )}
        {briefing.weather && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-purple">Weather{briefing.locationLabel ? ` · ${briefing.locationLabel}` : ""}</p>
            <p className="mt-1 text-sm text-text-body">{Math.round(briefing.weather.temperatureC)}°C, {briefing.weather.conditions}</p>
          </div>
        )}
        {briefing.recommendation && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-purple">Recommended</p>
            <p className="mt-1 text-sm text-text-body">{briefing.recommendation.text}</p>
          </div>
        )}
      </div>
    </div>
  );
}
