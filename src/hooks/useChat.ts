"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ChatMsg = { role: "user" | "assistant"; content: string; createdAt: number };

export function useChat(onAssistantComplete?: (text: string) => void) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [loading, setLoading] = useState(false); // waiting for the first token
  const [streaming, setStreaming] = useState(false); // tokens actively arriving
  const [error, setError] = useState<string | null>(null);
  const onCompleteRef = useRef(onAssistantComplete);
  useEffect(() => {
    onCompleteRef.current = onAssistantComplete;
  });
  const abortRef = useRef<AbortController | null>(null);
  const busy = loading || streaming;

  useEffect(() => {
    fetch("/api/chat")
      .then((r) => r.json())
      .then((history: { role: string; content: string; createdAt: string }[]) =>
        setMessages(
          history.map((h) => ({
            role: h.role as "user" | "assistant",
            content: h.content,
            createdAt: new Date(h.createdAt).getTime(),
          })),
        ),
      )
      .catch(() => {});
  }, []);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || busy) return;
      setError(null);
      setMessages((m) => [
        ...m,
        { role: "user", content: trimmed, createdAt: Date.now() },
        { role: "assistant", content: "", createdAt: Date.now() },
      ]);
      setLoading(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: trimmed }),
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
        if (acc.trim()) onCompleteRef.current?.(acc);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          // user-initiated cancel; keep whatever partial text streamed in
        } else {
          setError(err instanceof Error ? err.message : "Something went wrong");
          setMessages((m) => m.slice(0, -2));
        }
      } finally {
        setLoading(false);
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [busy],
  );

  const stopGenerating = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const clearHistory = useCallback(async () => {
    await fetch("/api/chat", { method: "DELETE" });
    setMessages([]);
  }, []);

  return { messages, loading, streaming, busy, error, sendMessage, stopGenerating, clearHistory };
}
