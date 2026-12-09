"use client";

import { useEffect, useState } from "react";
import FloatingPanel from "./FloatingPanel";

type ConversationSummary = { id: number; title: string; updatedAt: string };

export default function StudyPartnerPreviewPanel({
  onOpenChat,
  onStartVoice,
}: {
  onOpenChat: () => void;
  onStartVoice: () => void;
}) {
  const [latest, setLatest] = useState<ConversationSummary | null>(null);

  useEffect(() => {
    fetch("/api/conversations")
      .then((r) => r.json())
      .then((d: { conversations: ConversationSummary[] }) => setLatest(d.conversations?.[0] ?? null))
      .catch(() => {});
  }, []);

  return (
    <FloatingPanel pill="AI Study Partner" tone="lavender">
      <div className="flex items-start gap-2.5">
        <div
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
          style={{ background: "linear-gradient(135deg, var(--deep-sage), var(--accent-lavender))" }}
        >
          <span className="text-xs font-semibold text-white">A</span>
        </div>
        <div className="min-w-0 flex-1 rounded-[10px] border border-card-border bg-background px-2.5 py-1.5 text-xs">
          {latest ? (
            <>
              <p className="truncate font-medium text-text-body">{latest.title}</p>
              <p className="mt-0.5 text-[10px] text-text-muted">{new Date(latest.updatedAt).toLocaleString()}</p>
            </>
          ) : (
            <p className="text-text-muted">No conversations yet — say hello.</p>
          )}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          onClick={onStartVoice}
          className="flex-1 rounded-full bg-dark-sage px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
        >
          Start Voice
        </button>
        <button
          onClick={onOpenChat}
          className="flex-1 rounded-full border border-card-border bg-background px-3 py-1.5 text-xs font-medium text-text-body hover:text-foreground"
        >
          Open Chat
        </button>
      </div>
    </FloatingPanel>
  );
}
