"use client";

import { useEffect, useRef, useState } from "react";
import DocumentDetail from "./knowledge/DocumentDetail";

type DocumentSummary = {
  id: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  error: string | null;
  pageCount: number | null;
  collectionId: number | null;
  archived: boolean;
  createdAt: string;
};

type Collection = { id: number; name: string; documentCount: number };

type SearchResult = { documentId: number; documentName: string; pageNumber: number | null; snippet: string; score: number };

const STATUS_COLOR: Record<string, string> = {
  processing: "bg-muted-gold text-foreground",
  ready: "bg-light-sage text-deep-sage",
  failed: "bg-red-500/15 text-red-500",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function KnowledgeStudioPanel() {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionFilter, setCollectionFilter] = useState<number | "all">("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<{ results: SearchResult[]; mode: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function load() {
    const qs = collectionFilter === "all" ? "" : `?collectionId=${collectionFilter}`;
    fetch(`/api/documents${qs}`).then((r) => r.json()).then((d) => setDocuments(d.documents ?? [])).catch(() => setDocuments([]));
    fetch("/api/documents/collections").then((r) => r.json()).then((d) => setCollections(d.collections ?? [])).catch(() => {});
  }
  useEffect(load, [collectionFilter]);

  async function handleUpload(file: File) {
    setUploading(true);
    setUploadMessage(null);
    try {
      const form = new FormData();
      form.append("file", file);
      if (collectionFilter !== "all") form.append("collectionId", String(collectionFilter));
      const res = await fetch("/api/documents", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setUploadMessage(data.error ?? "Upload failed.");
      } else if (data.duplicate) {
        setUploadMessage(data.message);
      } else {
        setUploadMessage(null);
      }
      load();
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function addCollection(e: React.FormEvent) {
    e.preventDefault();
    if (!newCollectionName.trim()) return;
    await fetch("/api/documents/collections", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newCollectionName.trim() }) });
    setNewCollectionName("");
    load();
  }

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!searchQuery.trim() || searching) return;
    setSearching(true);
    try {
      const res = await fetch("/api/documents/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: searchQuery.trim(), collectionId: collectionFilter === "all" ? undefined : collectionFilter }),
      });
      const data = await res.json();
      setSearchResults(data);
    } finally {
      setSearching(false);
    }
  }

  if (selectedId !== null) {
    return <DocumentDetail documentId={selectedId} onBack={() => { setSelectedId(null); load(); }} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setCollectionFilter("all")}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition-colors ${collectionFilter === "all" ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "text-muted hover:bg-card hover:text-foreground"}`}
          >
            All Documents
          </button>
          {collections.map((c) => (
            <button
              key={c.id}
              onClick={() => setCollectionFilter(c.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition-colors ${collectionFilter === c.id ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "text-muted hover:bg-card hover:text-foreground"}`}
            >
              {c.name} ({c.documentCount})
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
            className="hidden"
            id="knowledge-upload-input"
          />
          <label
            htmlFor="knowledge-upload-input"
            className="cursor-pointer rounded-full border border-card-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-background"
          >
            {uploading ? "Uploading…" : "+ Upload Document"}
          </label>
        </div>
      </div>

      {uploadMessage && <div className="rounded-xl border border-card-border bg-card p-3 text-xs text-text-secondary">{uploadMessage}</div>}

      <form onSubmit={addCollection} className="flex gap-2">
        <input
          placeholder="New collection name"
          value={newCollectionName}
          onChange={(e) => setNewCollectionName(e.target.value)}
          className="w-48 rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
        />
        <button type="submit" className="rounded-lg border border-card-border px-3 py-1 text-xs hover:bg-background">Add Collection</button>
      </form>

      <form onSubmit={runSearch} className="flex gap-2 rounded-2xl border border-card-border bg-card p-4">
        <input
          placeholder="Search by meaning across your documents…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="flex-1 rounded-lg border border-card-border bg-background px-3 py-2 text-sm"
        />
        <button type="submit" disabled={searching} className="shrink-0 rounded-lg bg-dark-sage px-4 py-2 text-xs font-medium text-white disabled:opacity-50">
          {searching ? "Searching…" : "Search"}
        </button>
      </form>

      {searchResults && (
        <div className="space-y-2 rounded-2xl border border-card-border bg-card p-4">
          <p className="text-[11px] text-text-muted">
            {searchResults.results.length === 0
              ? "No relevant passages found."
              : `${searchResults.mode === "semantic" ? "Semantic" : "Keyword"} match — ${searchResults.results.length} result(s).`}
          </p>
          {searchResults.results.map((r, i) => (
            <button key={i} onClick={() => setSelectedId(r.documentId)} className="block w-full rounded-lg border border-card-border bg-background/50 p-3 text-left hover:border-accent-sage">
              <p className="text-xs font-medium text-foreground">
                {r.documentName}
                {r.pageNumber !== null && <span className="text-text-muted"> · page {r.pageNumber}</span>}
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">{r.snippet}</p>
            </button>
          ))}
        </div>
      )}

      {documents === null ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading documents…</div>
      ) : documents.length === 0 ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-center text-sm text-muted">
          No documents yet — upload one above, or ask AIRA in chat to help you work with uploaded study material.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {documents.map((d) => (
            <button key={d.id} onClick={() => setSelectedId(d.id)} className="flex flex-col gap-1.5 rounded-2xl border border-card-border bg-card p-4 text-left transition-colors hover:border-accent-sage">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-sm font-medium text-foreground">{d.fileName}</p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_COLOR[d.status] ?? ""}`}>{d.status}</span>
              </div>
              <p className="text-[11px] text-text-muted">
                {formatBytes(d.sizeBytes)}
                {d.pageCount ? ` · ${d.pageCount} page(s)` : ""} · {new Date(d.createdAt).toLocaleDateString()}
              </p>
              {d.status === "failed" && d.error && <p className="text-[11px] text-red-500">{d.error}</p>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
