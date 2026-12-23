"use client";

import { useState } from "react";
import { useConversations, type ConversationSummary } from "@/hooks/useConversations";
import { PencilIcon, XIcon } from "@/components/icons";

export default function ConversationSidebar({
  activeId,
  setActiveId,
}: {
  activeId: number | null;
  setActiveId: (id: number) => void;
}) {
  const {
    conversations,
    query,
    setQuery,
    nextCursor,
    loading,
    loadMore,
    createNew,
    rename,
    remove,
    deletingId,
    deleteError,
    clearDeleteError,
  } = useConversations(activeId, setActiveId);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ConversationSummary | null>(null);

  function startEdit(c: ConversationSummary) {
    setEditingId(c.id);
    setEditTitle(c.title);
  }

  async function saveEdit() {
    if (editingId && editTitle.trim()) await rename(editingId, editTitle.trim());
    setEditingId(null);
  }

  function openDeleteConfirm(c: ConversationSummary) {
    clearDeleteError();
    setPendingDelete(c);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const ok = await remove(pendingDelete.id);
    if (ok) setPendingDelete(null);
    // on failure, dialog stays open with deleteError shown so the user can retry or cancel
  }

  return (
    <div className="flex w-full flex-col gap-2 rounded-2xl border border-card-border bg-card p-3 lg:w-60">
      <button
        onClick={createNew}
        className="rounded-xl bg-gradient-to-br from-accent-sage to-accent-lavender px-3 py-2 text-sm font-medium text-white"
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
            {/* Always in the DOM and tappable — opacity-only reveal (not display:none)
                so these work on touch devices where :hover never fires, not just desktop. */}
            <button
              onClick={() => startEdit(c)}
              className="shrink-0 text-muted opacity-60 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
              title="Rename"
            >
              <PencilIcon />
            </button>
            <button
              onClick={() => openDeleteConfirm(c)}
              className="shrink-0 text-muted opacity-60 transition-opacity hover:text-red-500 focus-visible:opacity-100 group-hover:opacity-100"
              title="Delete"
            >
              <XIcon />
            </button>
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

      {pendingDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(23,19,41,0.5)] p-4">
          <div className="w-full max-w-sm rounded-2xl border border-card-border bg-card p-5 shadow-xl">
            <h3 className="font-serif text-lg italic text-foreground">Delete conversation?</h3>
            <p className="mt-2 text-sm text-text-secondary">
              &ldquo;{pendingDelete.title}&rdquo; and all its messages will be permanently deleted. This can&apos;t be undone.
            </p>
            {deleteError && (
              <p className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-500">{deleteError}</p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  clearDeleteError();
                  setPendingDelete(null);
                }}
                disabled={deletingId === pendingDelete.id}
                className="rounded-full border border-card-border px-4 py-1.5 text-sm text-text-secondary hover:text-foreground disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={deletingId === pendingDelete.id}
                className="rounded-full bg-red-500 px-4 py-1.5 text-sm font-medium text-white disabled:opacity-60"
              >
                {deletingId === pendingDelete.id ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
