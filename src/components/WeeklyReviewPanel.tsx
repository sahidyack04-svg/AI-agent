"use client";

import { useEffect, useState } from "react";

type Review = { id: number; weekStartDateKey: string; summary: string; userCorrections: string | null };

export default function WeeklyReviewPanel() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [review, setReview] = useState<Review | null>(null);
  const [corrections, setCorrections] = useState("");
  const [saving, setSaving] = useState(false);

  function load() {
    const d = new Date();
    d.setDate(d.getDate() + weekOffset * 7);
    const week = d.toISOString().slice(0, 10);
    fetch(`/api/weekly-review?week=${week}`)
      .then((r) => r.json())
      .then((data) => {
        setReview(data.review ?? null);
        setCorrections(data.review?.userCorrections ?? "");
      })
      .catch(() => {});
  }
  useEffect(load, [weekOffset]);

  async function saveCorrections() {
    if (!review) return;
    setSaving(true);
    try {
      await fetch("/api/weekly-review", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weekStartDateKey: review.weekStartDateKey, userCorrections: corrections }),
      });
      load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center gap-3">
        <button onClick={() => setWeekOffset((w) => w - 1)} className="rounded-full border border-card-border px-3 py-1.5 text-xs hover:bg-background">
          ← Previous week
        </button>
        <span className="text-sm text-text-muted">{review?.weekStartDateKey ?? "…"}</span>
        <button onClick={() => setWeekOffset((w) => Math.min(0, w + 1))} disabled={weekOffset >= 0} className="rounded-full border border-card-border px-3 py-1.5 text-xs hover:bg-background disabled:opacity-40">
          Next week →
        </button>
      </div>

      {!review ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading review…</div>
      ) : (
        <>
          <div className="rounded-2xl border border-card-border bg-card p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">This Week, From Real Activity</p>
            <p className="mt-2 whitespace-pre-wrap text-sm text-text-body">{review.summary}</p>
          </div>

          <div className="space-y-2 rounded-2xl border border-card-border bg-card p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Your Notes &amp; Corrections</p>
            <textarea
              placeholder="Did AIRA get something wrong, or miss something that mattered? Add your own notes here."
              value={corrections}
              onChange={(e) => setCorrections(e.target.value)}
              className="w-full rounded-lg border border-card-border bg-background px-3 py-2 text-sm"
              rows={4}
            />
            <button onClick={saveCorrections} disabled={saving} className="rounded-lg bg-dark-sage px-4 py-2 text-xs font-medium text-white disabled:opacity-50">
              {saving ? "Saving…" : "Save Notes"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
