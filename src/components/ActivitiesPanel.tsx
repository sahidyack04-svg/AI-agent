"use client";

import { useEffect, useState } from "react";

type Activity = { type: "log" | "score" | "reminder"; text: string; date: string };

export default function ActivitiesPanel() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/activities")
      .then((r) => r.json())
      .then(setActivities)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading activity…</div>;
  }

  if (activities.length === 0) {
    return (
      <div className="rounded-2xl border border-card-border bg-card p-6 text-center text-sm text-muted">
        No study activity recorded yet. Log study sessions or test scores in Study Progress to see them here.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-card-border bg-card p-5">
      <h2 className="text-sm font-medium">Recent Activities</h2>
      <ul className="mt-3 space-y-2">
        {activities.map((a, i) => (
          <li key={i} className="flex items-center justify-between gap-3 rounded-lg bg-background px-3 py-2 text-sm">
            <span>{a.text}</span>
            <span className="shrink-0 text-xs text-muted">{new Date(a.date).toLocaleDateString()}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
