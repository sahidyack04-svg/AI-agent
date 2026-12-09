"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ConversationSummary = { id: number; title: string; updatedAt: string; createdAt: string };

export function useConversations(activeId: number | null, setActiveId: (id: number) => void) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [query, setQuery] = useState("");
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback((q: string, reset: boolean) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    fetch(`/api/conversations?${params}`)
      .then((r) => r.json())
      .then((data: { conversations: ConversationSummary[]; nextCursor: number | null }) => {
        setConversations((prev) => (reset ? data.conversations : [...prev, ...data.conversations]));
        setNextCursor(data.nextCursor);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const id = setTimeout(() => load(query, true), query ? 300 : 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function loadMore() {
    if (!nextCursor) return;
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    params.set("cursor", String(nextCursor));
    fetch(`/api/conversations?${params}`)
      .then((r) => r.json())
      .then((data: { conversations: ConversationSummary[]; nextCursor: number | null }) => {
        setConversations((prev) => [...prev, ...data.conversations]);
        setNextCursor(data.nextCursor);
      })
      .finally(() => setLoading(false));
  }

  const creatingRef = useRef(false);

  async function createNew() {
    // Synchronous guard — prevents a fast double-click on "+ New Chat" from
    // firing two POSTs before React re-renders a disabled/loading state.
    if (creatingRef.current) return;
    creatingRef.current = true;
    try {
      const res = await fetch("/api/conversations", { method: "POST" });
      const conv = await res.json();
      setActiveId(conv.id);
      load(query, true);
      return conv.id as number;
    } finally {
      creatingRef.current = false;
    }
  }

  async function rename(id: number, title: string) {
    await fetch(`/api/conversations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
    load(query, true);
  }

  async function remove(id: number): Promise<boolean> {
    setDeletingId(id);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/conversations/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: "Delete failed" }));
        setDeleteError(body.error ?? "Couldn't delete this conversation. Try again.");
        return false;
      }

      // Remove immediately from the local list rather than waiting on the
      // follow-up load() — the UI should reflect a confirmed server deletion
      // right away, not lag behind a second round trip.
      setConversations((prev) => prev.filter((c) => c.id !== id));

      if (activeId === id) {
        const remaining = conversations.filter((c) => c.id !== id);
        if (remaining.length > 0) setActiveId(remaining[0].id);
        else await createNew();
      }

      load(query, true);
      return true;
    } catch {
      setDeleteError("Couldn't reach the server to delete this conversation. Try again.");
      return false;
    } finally {
      setDeletingId(null);
    }
  }

  function refresh() {
    load(query, true);
  }

  return {
    conversations,
    query,
    setQuery,
    nextCursor,
    loading,
    loadMore,
    createNew,
    rename,
    remove,
    refresh,
    deletingId,
    deleteError,
    clearDeleteError: () => setDeleteError(null),
  };
}
