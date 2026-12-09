"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/hooks/useSettings";

type Topic = { id: number };
type Chapter = { id: number; name: string; status: string; term: { id: number; name: string } | null; topics: Topic[] };
type Subject = { id: number; name: string; chapters: Chapter[] };
type Term = { id: number; name: string };

function StatTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-card-border bg-background p-3 text-center">
      <p className="text-lg font-semibold">{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  );
}

function SubjectCard({ subject }: { subject: Subject }) {
  const totalChapters = subject.chapters.length;
  const totalTopics = subject.chapters.reduce((n, c) => n + c.topics.length, 0);
  const completed = subject.chapters.filter((c) => c.status === "completed").length;

  const byTerm = new Map<string, number>();
  for (const c of subject.chapters) {
    const key = c.term?.name ?? "Unassigned";
    byTerm.set(key, (byTerm.get(key) ?? 0) + 1);
  }

  return (
    <div className="rounded-xl border border-card-border bg-background p-3">
      <p className="text-sm font-medium">{subject.name}</p>
      <ul className="mt-1.5 space-y-0.5 text-xs text-muted">
        <li>
          {totalChapters} chapter{totalChapters === 1 ? "" : "s"}
        </li>
        <li>
          {totalTopics} topic{totalTopics === 1 ? "" : "s"}
        </li>
        {[...byTerm.entries()].map(([term, count]) => (
          <li key={term}>
            {term}: {count} chapter{count === 1 ? "" : "s"}
          </li>
        ))}
        <li className="pt-1 font-medium text-foreground">
          Completed: {completed} / {totalChapters}
        </li>
      </ul>
    </div>
  );
}

export default function OverviewTab() {
  const { settings, loaded: settingsLoaded } = useSettings();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetch("/api/subjects").then((r) => r.json()), fetch("/api/terms").then((r) => r.json())])
      .then(([subs, trms]) => {
        setSubjects(subs);
        setTerms(trms);
      })
      .finally(() => setLoading(false));
  }, []);

  if (!settingsLoaded || loading) {
    return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading overview…</div>;
  }

  const totalChapters = subjects.reduce((n, s) => n + s.chapters.length, 0);
  const totalTopics = subjects.reduce((n, s) => n + s.chapters.reduce((m, c) => m + c.topics.length, 0), 0);
  const completedChapters = subjects.reduce((n, s) => n + s.chapters.filter((c) => c.status === "completed").length, 0);
  const completionPct = totalChapters === 0 ? 0 : Math.round((completedChapters / totalChapters) * 100);

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
        <div>
          <h2 className="text-sm font-medium">
            {settings.schoolName || "Your school"} {settings.grade ? `· ${settings.grade}` : ""}
          </h2>
          <p className="text-xs text-muted">
            {[settings.curriculum, settings.academicYear].filter(Boolean).join(" · ") || "Add your academic profile to see it here."}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatTile label="Terms" value={terms.length} />
          <StatTile label="Subjects" value={subjects.length} />
          <StatTile label="Chapters" value={totalChapters} />
          <StatTile label="Topics" value={totalTopics} />
        </div>

        <div className="rounded-xl border border-card-border bg-background p-3">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Syllabus completion</span>
            <span>{completionPct}%</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-card">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent-sage to-accent-lavender"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">Subjects</h2>
        {subjects.length === 0 ? (
          <p className="text-xs text-muted">No subjects configured yet.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {subjects.map((s) => (
              <SubjectCard key={s.id} subject={s} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
