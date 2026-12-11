"use client";

import { useEffect, useState } from "react";
import DashboardCard, { LinkOut } from "./DashboardCard";

type Summary = {
  totalDocuments: number;
  readyCount: number;
  processingCount: number;
  failedCount: number;
  recentDocuments: { id: number; fileName: string; status: string }[];
  collections: { id: number; name: string; documentCount: number }[];
  recentSearches: { query: string; resultCount: number; mode: string }[];
};

export default function KnowledgeOverviewPanel({ onOpen }: { onOpen: () => void }) {
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    fetch("/api/documents/dashboard-summary").then((r) => r.json()).then(setSummary).catch(() => {});
  }, []);

  if (!summary) return null;
  if (summary.totalDocuments === 0) {
    return (
      <DashboardCard title="Knowledge Studio" action={<LinkOut onClick={onOpen}>Open Knowledge Studio</LinkOut>}>
        <p className="text-sm text-text-secondary">No documents yet — upload study material or notes to search and ask AIRA about them.</p>
      </DashboardCard>
    );
  }

  return (
    <DashboardCard title="Knowledge Studio" action={<LinkOut onClick={onOpen}>Open Knowledge Studio</LinkOut>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-background px-2 py-2">
            <p className="text-lg font-semibold text-foreground">{summary.totalDocuments}</p>
            <p className="text-[10px] text-text-muted">Documents</p>
          </div>
          <div className="rounded-lg bg-background px-2 py-2">
            <p className="text-lg font-semibold text-foreground">{summary.readyCount}</p>
            <p className="text-[10px] text-text-muted">Ready</p>
          </div>
          <div className="rounded-lg bg-background px-2 py-2">
            <p className={`text-lg font-semibold ${summary.failedCount > 0 ? "text-muted-purple" : "text-foreground"}`}>{summary.failedCount}</p>
            <p className="text-[10px] text-text-muted">Failed</p>
          </div>
        </div>

        {summary.recentDocuments.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Recent Documents</p>
            <ul className="mt-1.5 space-y-1">
              {summary.recentDocuments.map((d) => (
                <li key={d.id} className="truncate text-xs text-text-body">{d.fileName}</li>
              ))}
            </ul>
          </div>
        )}

        {summary.recentSearches.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-purple">Recent Searches</p>
            <ul className="mt-1.5 space-y-1">
              {summary.recentSearches.map((s, i) => (
                <li key={i} className="truncate text-xs text-text-body">
                  &ldquo;{s.query}&rdquo; <span className="text-text-muted">({s.resultCount} result{s.resultCount === 1 ? "" : "s"})</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </DashboardCard>
  );
}
