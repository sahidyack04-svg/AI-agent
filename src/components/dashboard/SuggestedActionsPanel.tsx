"use client";

import { useEffect, useState } from "react";
import DashboardCard from "./DashboardCard";
import type { Section } from "@/components/Sidebar";

type Suggestion = { id: number; kind: string; sourceType: string | null; title: string; reason: string };

const KIND_TO_SECTION: Record<string, Section> = {
  propose_milestones: "dashboard",
  revisit_stale_project: "projects",
  unblock_project: "projects",
  practice_weak_topic: "academics",
  review_document: "knowledge",
};

export default function SuggestedActionsPanel({ onNavigate }: { onNavigate: (s: Section) => void }) {
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);

  function load() {
    fetch("/api/suggested-actions").then((r) => r.json()).then((d) => setSuggestions(d.suggestions ?? [])).catch(() => setSuggestions([]));
  }
  useEffect(load, []);

  async function respond(id: number, status: "accepted" | "dismissed") {
    setSuggestions((prev) => prev?.filter((s) => s.id !== id) ?? null);
    await fetch(`/api/suggested-actions/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }).catch(() => {});
  }

  if (!suggestions || suggestions.length === 0) return null;

  return (
    <DashboardCard title="Suggested For You">
      <ul className="space-y-2">
        {suggestions.map((s) => (
          <li key={s.id} className="rounded-[10px] border border-card-border bg-background px-3 py-2">
            <p className="text-sm font-medium text-foreground">{s.title}</p>
            <p className="mt-0.5 text-xs text-text-secondary">{s.reason}</p>
            <div className="mt-1.5 flex gap-2">
              <button
                onClick={() => {
                  respond(s.id, "accepted");
                  onNavigate(KIND_TO_SECTION[s.kind] ?? "dashboard");
                }}
                className="rounded-full border border-card-border px-2.5 py-1 text-xs hover:text-foreground"
              >
                Take a look
              </button>
              <button onClick={() => respond(s.id, "dismissed")} className="rounded-full border border-card-border px-2.5 py-1 text-xs text-text-secondary hover:text-red-500">
                Not now
              </button>
            </div>
          </li>
        ))}
      </ul>
    </DashboardCard>
  );
}
