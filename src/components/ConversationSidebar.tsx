"use client";

import { useState } from "react";
import { useConversations, type ConversationSummary } from "@/hooks/useConversations";

export default function ConversationSidebar({
  activeId,
  setActiveId,
}: {
  activeId: number | null;
  setActiveId: (id: number) => void;
}) {
  const { conversations, query, setQuery, nextCursor, loading, loadMore, createNew, rename, remove } =
    useConversations(activeId, setActiveId);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  function startEdit(c: ConversationSummary) {
    setEditingId(c.id);
    setEditTitle(c.title);
  }

  async function saveEdit() {
    if (editingId && editTitle.trim()) await rename(editingId, editTitle.trim());
    setEditingId(null);
  }

  return (
    <div className="flex w-full flex-col gap-2 lg:w-60">
      <button
        onClick={createNew}
        className="rounded-xl bg-gradient-to-br from-accent-blue to-accent-violet px-3 py-2 text-sm font-medium text-white"
      >
        + New Chat
      </button>

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search conversations…"
        className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs"
      />

      <div className="flex flex-col gap-1 overflow-y-auto">
        {conversations.map((c) => (
          <div
            key={c.id}
            className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs ${
              activeId === c.id ? "bg-card text-foreground" : "text-muted hover:bg-card"
            }`}
          >
            {editingId === c.id ? (
              <input
                autoFocus
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                onBlur={saveEdit}
                onKeyDown={(e) => e.key === "Enter" && saveEdit()}
                className="flex-1 rounded border border-card-border bg-background px-1 py-0.5 text-xs"
              />
            ) : (
              <button onClick={() => setActiveId(c.id)} className="flex-1 truncate text-left">
                {c.title}
              </button>
            )}
            <button
              onClick={() => startEdit(c)}
              className="hidden shrink-0 text-muted hover:text-foreground group-hover:inline"
              title="Rename"
            >
              ✎
            </button>
            {confirmDeleteId === c.id ? (
              <button
                onClick={() => {
                  remove(c.id);
                  setConfirmDeleteId(null);
                }}
                className="shrink-0 text-red-500"
                title="Confirm delete"
              >
                ✓
              </button>
            ) : (
              <button
                onClick={() => setConfirmDeleteId(c.id)}
                className="hidden shrink-0 text-muted hover:text-red-500 group-hover:inline"
                title="Delete"
              >
                ×
              </button>
            )}
          </div>
        ))}
        {conversations.length === 0 && !loading && (
          <p className="px-2 py-1 text-xs text-muted">No conversations yet.</p>
        )}
        {nextCursor && (
          <button onClick={loadMore} className="px-2 py-1 text-xs text-muted hover:text-foreground">
            {loading ? "Loading…" : "Load more"}
          </button>
        )}
      </div>
    </div>
  );
}
