"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ChatMsg = { role: "user" | "assistant"; content: string };

export function useChat(onAssistantComplete?: (text: string) => void) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onCompleteRef = useRef(onAssistantComplete);
  onCompleteRef.current = onAssistantComplete;

  useEffect(() => {
    fetch("/api/chat")
      .then((r) => r.json())
      .then((history: { role: string; content: string }[]) =>
        setMessages(history.map((h) => ({ role: h.role as "user" | "assistant", content: h.content }))),
      )
      .catch(() => {});
  }, []);

  const sendMessage = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setError(null);
    setMessages((m) => [...m, { role: "user", content: trimmed }, { role: "assistant", content: "" }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(body.error ?? "Request failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages((m) => {
          const copy = [...m];
          copy[copy.length - 1] = { role: "assistant", content: acc };
          return copy;
        });
      }
      onCompleteRef.current?.(acc);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setMessages((m) => m.slice(0, -1));
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  return { messages, loading, error, sendMessage };
}
