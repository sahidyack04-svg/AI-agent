"use client";

import { useEffect, useState } from "react";

type Decision = {
  id: number;
  question: string;
  options: string[];
  prioritiesConsidered: string | null;
  recommendation: string | null;
  missingInfo: string | null;
  finalChoice: string | null;
  status: string;
  createdAt: string;
};

export default function DecisionsPanel() {
  const [decisions, setDecisions] = useState<Decision[] | null>(null);
  const [choiceDraft, setChoiceDraft] = useState<Record<number, string>>({});

  function load() {
    fetch("/api/decisions").then((r) => r.json()).then((d) => setDecisions(d.decisions ?? [])).catch(() => setDecisions([]));
  }
  useEffect(load, []);

  async function saveFinalChoice(id: number) {
    const finalChoice = choiceDraft[id]?.trim();
    if (!finalChoice) return;
    await fetch(`/api/decisions/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ finalChoice }) });
    load();
  }

  if (decisions === null) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading decisions…</div>;

  return (
    <div className="space-y-4">
      {decisions.length === 0 ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-center text-sm text-muted">
          No decisions recorded yet — ask AIRA in chat something like &quot;should I choose A or B?&quot; and it will walk through the trade-offs with you.
        </div>
      ) : (
        decisions.map((d) => (
          <div key={d.id} className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="font-serif text-base italic text-foreground">{d.question}</p>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${d.status === "decided" ? "bg-light-sage text-deep-sage" : "bg-pale-lavender/50 text-deep-sage"}`}>
                {d.status}
              </span>
            </div>
            {d.options.length > 0 && <p className="text-xs text-text-muted">Options considered: {d.options.join(", ")}</p>}
            {d.recommendation && <p className="text-sm text-text-body">{d.recommendation}</p>}
            {d.missingInfo && <p className="text-xs text-muted-purple">Missing info: {d.missingInfo}</p>}
            {d.finalChoice ? (
              <p className="text-sm font-medium text-deep-sage">Your choice: {d.finalChoice}</p>
            ) : (
              <div className="flex gap-2 pt-1">
                <input
                  placeholder="What did you decide?"
                  value={choiceDraft[d.id] ?? ""}
                  onChange={(e) => setChoiceDraft((c) => ({ ...c, [d.id]: e.target.value }))}
                  className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
                />
                <button onClick={() => saveFinalChoice(d.id)} className="rounded-lg border border-card-border px-3 py-1 text-xs hover:bg-background">
                  Save
                </button>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
