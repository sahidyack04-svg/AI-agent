"use client";

import { useEffect, useRef, useState } from "react";
import { useChat } from "@/hooks/useChat";
import type { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export default function ChatMode({ tts }: { tts: ReturnType<typeof useSpeechSynthesis> }) {
  const { messages, loading, streaming, busy, error, sendMessage, stopGenerating } = useChat();
  const [input, setInput] = useState("");
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!tts.speaking) setSpeakingIndex(null);
  }, [tts.speaking]);

  function replay(index: number, text: string) {
    setSpeakingIndex(index);
    tts.speak(text);
  }

  return (
    <div className="flex h-full flex-col rounded-2xl border border-card-border bg-card">
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
        {messages.length === 0 && (
          <p className="text-sm text-muted">
            Ask AIRA anything — e.g. &quot;What should I study today?&quot;
          </p>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex max-w-[85%] flex-col gap-1 ${m.role === "user" ? "ml-auto items-end" : "items-start"}`}
          >
            <div className={`flex items-end gap-2 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
              <div
                className={`rounded-xl px-3 py-2 text-sm whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-gradient-to-br from-accent-blue to-accent-violet text-white"
                    : "bg-background border border-card-border"
                }`}
              >
                {m.content || (loading && i === messages.length - 1 ? "…" : "")}
              </div>
              {m.role === "assistant" && m.content && tts.supported && (
                <button
                  onClick={() => (speakingIndex === i ? tts.stop() : replay(i, m.content))}
                  title={speakingIndex === i ? "Stop" : "Play"}
                  className="shrink-0 rounded-full border border-card-border p-1.5 text-muted hover:text-foreground"
                >
                  {speakingIndex === i ? <StopIcon /> : <SpeakerIcon />}
                </button>
              )}
            </div>
            <span className="px-1 text-[10px] text-muted">{formatTime(m.createdAt)}</span>
          </div>
        ))}
        {streaming && (
          <button
            onClick={stopGenerating}
            className="rounded-full border border-card-border bg-background px-3 py-1 text-xs text-muted hover:text-foreground"
          >
            Stop generating
          </button>
        )}
      </div>

      {error && (
        <div className="mx-4 mb-2 rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-500">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const text = input;
          setInput("");
          sendMessage(text);
        }}
        className="flex gap-2 border-t border-card-border p-3"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a message…"
          disabled={busy}
          className="flex-1 rounded-lg border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent-blue disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="rounded-lg bg-gradient-to-br from-accent-blue to-accent-violet px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}

function SpeakerIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" strokeLinecap="round" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
    </svg>
  );
}
