"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type StagedAttachment = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  extractedText: string | null;
  truncated?: boolean;
  isImage: boolean;
  dataBase64: string | null;
  error: string | null;
};

export type ChatAttachment = { id: number; fileName: string; mimeType: string; parseError: string | null };
export type ChatMsg = {
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  attachments?: ChatAttachment[];
};

export function useChat(conversationId: number | null, onAssistantComplete?: (text: string) => void, mode?: "chat" | "voice") {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [loading, setLoading] = useState(false); // waiting for the first token
  const [streaming, setStreaming] = useState(false); // tokens actively arriving
  const [error, setError] = useState<string | null>(null);
  const onCompleteRef = useRef(onAssistantComplete);
  useEffect(() => {
    onCompleteRef.current = onAssistantComplete;
  });
  const abortRef = useRef<AbortController | null>(null);
  // Synchronous guard against double-invocation (e.g. a fast double-click, or
  // Enter racing a click) in the window before React re-renders with the
  // `busy` state — `busy` itself only updates after a render, too late to
  // stop a second call made in the same tick.
  const busyRef = useRef(false);
  const busy = loading || streaming;

  useEffect(() => {
    // A request in flight for the PREVIOUS conversation must not keep mutating
    // `messages` after we switch — otherwise its streamed tokens land on the
    // newly-loaded conversation's last message, and loading/streaming can get
    // stuck true for a conversation that never actually sent anything.
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setStreaming(false);
    setError(null);

    if (!conversationId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/conversations/${conversationId}`)
      .then((r) => r.json())
      .then((history: { role: string; content: string; createdAt: string; attachments: ChatAttachment[] }[]) => {
        if (cancelled) return;
        setMessages(
          history.map((h) => ({
            role: h.role as "user" | "assistant",
            content: h.content,
            createdAt: new Date(h.createdAt).getTime(),
            attachments: h.attachments,
          })),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      // Covers unmount too (e.g. switching Voice Mode -> Chat Mode, which
      // unmounts this hook instance) — without this, an in-flight request
      // keeps streaming into a component no one is listening to anymore.
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [conversationId]);

  const runRequest = useCallback(
    async (payload: Record<string, unknown>, optimistic: ChatMsg[]) => {
      if (!conversationId || busy || busyRef.current) return;
      busyRef.current = true;
      const requestConversationId = conversationId;
      setError(null);
      setMessages((m) => [...m, ...optimistic]);
      setLoading(true);

      const controller = new AbortController();
      abortRef.current = controller;
      // True only while THIS request's controller is still the active one —
      // i.e. the user hasn't switched conversations or started another
      // request since. Every state update below is gated on this so a
      // superseded request can never corrupt a different conversation's state.
      const isCurrent = () => abortRef.current === controller;

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId: requestConversationId, mode, ...payload }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const body = await res.json().catch(() => ({ error: "Request failed" }));
          throw new Error(body.error ?? "Request failed");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let acc = "";
        let first = true;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!isCurrent()) {
            // Superseded (conversation switched, or stopped+regenerated) — drain
            // the reader so the underlying connection closes cleanly, but stop
            // touching shared state.
            continue;
          }
          if (first) {
            setLoading(false);
            setStreaming(true);
            first = false;
          }
          acc += decoder.decode(value, { stream: true });
          setMessages((m) => {
            const copy = [...m];
            copy[copy.length - 1] = { ...copy[copy.length - 1], content: acc };
            return copy;
          });
        }
        if (acc.trim() && isCurrent()) onCompleteRef.current?.(acc);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          // user-initiated cancel or superseded request; keep whatever partial text streamed in
        } else if (isCurrent()) {
          setError(err instanceof Error ? err.message : "Something went wrong");
          setMessages((m) => m.slice(0, -optimistic.length));
        }
      } finally {
        busyRef.current = false;
        if (isCurrent()) {
          setLoading(false);
          setStreaming(false);
          abortRef.current = null;
        }
      }
    },
    [conversationId, busy, mode],
  );

  const sendMessage = useCallback(
    (text: string, attachments?: StagedAttachment[]) => {
      const trimmed = text.trim();
      if (!trimmed && !attachments?.length) return;
      return runRequest(
        { message: trimmed, attachments },
        [
          {
            role: "user",
            content: trimmed,
            createdAt: Date.now(),
            attachments: attachments?.map((a, i) => ({ id: -i - 1, fileName: a.fileName, mimeType: a.mimeType, parseError: a.error })),
          },
          { role: "assistant", content: "", createdAt: Date.now() },
        ],
      );
    },
    [runRequest],
  );

  const regenerate = useCallback(() => {
    setMessages((m) => (m[m.length - 1]?.role === "assistant" ? m.slice(0, -1) : m));
    return runRequest({ regenerate: true }, [{ role: "assistant", content: "", createdAt: Date.now() }]);
  }, [runRequest]);

  const stopGenerating = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return { messages, loading, streaming, busy, error, sendMessage, regenerate, stopGenerating };
}
