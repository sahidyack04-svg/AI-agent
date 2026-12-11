"use client";

import { useEffect, useState } from "react";

type Chunk = { id: number; pageNumber: number | null; order: number; text: string };
type DocumentFull = {
  id: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  error: string | null;
  pageCount: number | null;
  archived: boolean;
  collection: { id: number; name: string } | null;
  chunks: Chunk[];
  hasOriginalFile: boolean;
};

type GraphEdge = { id: number; source: { type: string; id: number; label: string }; target: { type: string; id: number; label: string }; reason: string | null };

const TABS = ["content", "connections"] as const;

export default function DocumentDetail({ documentId, onBack }: { documentId: number; onBack: () => void }) {
  const [doc, setDoc] = useState<DocumentFull | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("content");
  const [edges, setEdges] = useState<GraphEdge[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [retrying, setRetrying] = useState(false);

  function load() {
    fetch(`/api/documents/${documentId}`).then((r) => r.json()).then((d) => setDoc(d.document ?? null)).catch(() => {});
  }
  useEffect(load, [documentId]);

  useEffect(() => {
    if (tab === "connections" && !edges) {
      fetch(`/api/intelligence-graph?entityType=document&entityId=${documentId}`).then((r) => r.json()).then((d) => setEdges(d.edges ?? [])).catch(() => setEdges([]));
    }
  }, [tab, documentId, edges]);

  async function retry() {
    setRetrying(true);
    try {
      await fetch(`/api/documents/${documentId}/retry`, { method: "POST" });
      load();
    } finally {
      setRetrying(false);
    }
  }

  async function toggleArchive() {
    if (!doc) return;
    await fetch(`/api/documents/${documentId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archived: !doc.archived }) });
    load();
  }

  async function remove() {
    await fetch(`/api/documents/${documentId}`, { method: "DELETE" });
    onBack();
  }

  if (!doc) {
    return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading document…</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button onClick={onBack} className="text-xs font-medium text-deep-sage hover:underline">
            ← All documents
          </button>
          <h2 className="mt-1 font-serif text-xl italic text-foreground">{doc.fileName}</h2>
          <p className="text-xs text-text-muted">
            {doc.status}
            {doc.pageCount ? ` · ${doc.pageCount} page(s)` : ""}
            {doc.collection ? ` · ${doc.collection.name}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {doc.status === "failed" && (
            <button onClick={retry} disabled={retrying} className="rounded-full border border-card-border px-3 py-1.5 text-xs hover:bg-background disabled:opacity-50">
              {retrying ? "Retrying…" : "Retry Processing"}
            </button>
          )}
          <button onClick={toggleArchive} className="rounded-full border border-card-border px-3 py-1.5 text-xs hover:bg-background">
            {doc.archived ? "Unarchive" : "Archive"}
          </button>
          {confirmDelete ? (
            <button onClick={remove} className="rounded-full bg-red-500 px-3 py-1.5 text-xs font-medium text-white">
              Confirm Delete
            </button>
          ) : (
            <button onClick={() => setConfirmDelete(true)} className="rounded-full border border-card-border px-3 py-1.5 text-xs text-text-secondary hover:text-red-500">
              Remove
            </button>
          )}
        </div>
      </div>

      {doc.status === "failed" && doc.error && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500">{doc.error}</div>
      )}

      <nav className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-full px-3 py-1.5 text-xs capitalize transition-colors ${tab === t ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "text-muted hover:bg-card hover:text-foreground"}`}
          >
            {t}
          </button>
        ))}
      </nav>

      {tab === "content" && (
        <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
          {doc.chunks.length === 0 ? (
            <p className="text-sm text-text-muted">No indexed content yet.</p>
          ) : (
            doc.chunks.map((c) => (
              <div key={c.id} className="rounded-lg border border-card-border bg-background/50 p-3">
                {c.pageNumber !== null && <p className="text-[11px] font-medium text-muted-purple">Page {c.pageNumber}</p>}
                <p className="mt-0.5 text-sm text-text-body whitespace-pre-wrap">{c.text}</p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "connections" && (
        <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5">
          {edges === null ? (
            <p className="text-sm text-muted">Loading connections…</p>
          ) : edges.length === 0 ? (
            <p className="text-sm text-text-muted">No known connections yet — AIRA looks for real mentions of this document in your goals, subjects, projects, and memories.</p>
          ) : (
            edges.map((e) => (
              <div key={e.id} className="rounded-lg border border-card-border bg-background/50 p-3">
                <p className="text-sm text-text-body">
                  <span className="font-medium text-foreground">{e.source.label}</span>
                  <span className="mx-1.5 text-text-muted">↔</span>
                  <span className="font-medium text-foreground">{e.target.label}</span>
                </p>
                {e.reason && <p className="mt-0.5 text-xs text-text-secondary">{e.reason}</p>}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
