"use client";

import { useEffect, useRef, useState } from "react";
import { useChat } from "@/hooks/useChat";
import { useFileUpload } from "@/hooks/useFileUpload";
import type { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { parseReminderMarker, parseTaskDeleteMarker } from "@/lib/reminderMarker";
import { PaperclipIcon, XIcon, CheckIcon } from "@/components/icons";
import MessageContent from "@/components/MessageContent";
import { useActiveSeasonalTheme } from "@/hooks/useActiveSeasonalTheme";

const MOMENT_PLACEHOLDER: Record<string, string> = {
  christmas: "Ask AIRA anything — or say Merry Christmas…",
  diwali: "Ask AIRA anything — or wish it a Happy Diwali…",
  pongal: "Ask AIRA anything — or wish it a Happy Pongal…",
};

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const ACCEPT =
  ".pdf,.docx,.doc,.txt,.csv,.xlsx,.xls,.pptx,.ppt,.png,.jpg,.jpeg,application/pdf,text/plain,text/csv,image/png,image/jpeg";

export default function ChatMode({
  conversationId,
  tts,
}: {
  conversationId: number | null;
  tts: ReturnType<typeof useSpeechSynthesis>;
}) {
  const { messages, loading, streaming, busy, error, sendMessage, regenerate, stopGenerating } =
    useChat(conversationId);
  const activeMoment = useActiveSeasonalTheme();
  const composerPlaceholder = (activeMoment && MOMENT_PLACEHOLDER[activeMoment.themeId]) || "Type a message… (Shift+Enter for a new line)";
  const upload = useFileUpload();
  const [input, setInput] = useState("");
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [resolvedReminders, setResolvedReminders] = useState<Record<number, "confirmed" | "cancelled">>({});
  const [resolvedTaskDeletes, setResolvedTaskDeletes] = useState<Record<number, "deleted" | "cancelled">>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  async function resolveReminder(id: number, action: "confirm" | "cancel") {
    await fetch("/api/reminders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    setResolvedReminders((r) => ({ ...r, [id]: action === "confirm" ? "confirmed" : "cancelled" }));
  }

  async function resolveTaskDelete(id: number, action: "confirm" | "cancel") {
    if (action === "confirm") {
      await fetch(`/api/daily-tasks?id=${id}`, { method: "DELETE" });
    }
    setResolvedTaskDeletes((r) => ({ ...r, [id]: action === "confirm" ? "deleted" : "cancelled" }));
  }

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

  function copyText(index: number, text: string) {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 1500);
    });
  }

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return; // Enter can reach here even while the Send button is disabled — never swallow the typed text
    const text = input;
    if (!text.trim() && upload.readyAttachments.length === 0) return;
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    sendMessage(text, upload.readyAttachments);
    upload.clear();
  }

  function handleComposerKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend(e);
    }
  }

  function autoGrow(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  const lastAssistantIndex = [...messages].map((m, i) => (m.role === "assistant" ? i : -1)).filter((i) => i >= 0).pop();

  return (
    <div
      className={`flex h-full flex-col rounded-2xl border bg-card transition-colors ${dragOver ? "border-accent-sage" : "border-card-border"}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files.length) upload.addFiles(e.dataTransfer.files);
      }}
    >
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 min-h-0">
       <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
        {messages.length === 0 && (
          <p className="text-sm text-muted">
            Ask AIRA anything, or attach a file — e.g. &quot;What should I study today?&quot;
          </p>
        )}
        {messages.map((m, i) => {
          const { cleanText: afterReminder, reminderId } = parseReminderMarker(m.content);
          const { cleanText, taskId: deleteTaskId } = parseTaskDeleteMarker(afterReminder);
          const resolution = reminderId ? resolvedReminders[reminderId] : undefined;
          const deleteResolution = deleteTaskId ? resolvedTaskDeletes[deleteTaskId] : undefined;
          return (
          <div
            key={i}
            className={`flex max-w-[85%] flex-col gap-1 ${m.role === "user" ? "ml-auto items-end" : "items-start"}`}
          >
            {m.attachments && m.attachments.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {m.attachments.map((a) => (
                  <span key={a.id} className="flex items-center gap-1 rounded-full border border-card-border bg-background px-2 py-0.5 text-[10px] text-muted">
                    <PaperclipIcon /> {a.fileName}
                  </span>
                ))}
              </div>
            )}
            <div className={`flex items-end gap-2 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
              <div
                className={`rounded-xl px-3 py-2 text-sm ${
                  m.role === "user"
                    ? "bg-pale-lavender text-foreground border border-card-border"
                    : "bg-card-secondary border border-card-border"
                }`}
              >
                {cleanText ? <MessageContent text={cleanText} /> : loading && i === messages.length - 1 ? "…" : ""}
                {reminderId && !resolution && (
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => resolveReminder(reminderId, "confirm")}
                      className="rounded-full bg-gradient-to-br from-accent-sage to-accent-lavender px-3 py-1 text-xs font-medium text-white"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => resolveReminder(reminderId, "cancel")}
                      className="rounded-full border border-card-border px-3 py-1 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                )}
                {reminderId && resolution && (
                  <p className="mt-2 text-xs text-muted">
                    {resolution === "confirmed" ? "Reminder scheduled ✓" : "Reminder cancelled"}
                  </p>
                )}
                {deleteTaskId && !deleteResolution && (
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => resolveTaskDelete(deleteTaskId, "confirm")}
                      className="rounded-full bg-red-500 px-3 py-1 text-xs font-medium text-white"
                    >
                      Delete
                    </button>
                    <button
                      onClick={() => resolveTaskDelete(deleteTaskId, "cancel")}
                      className="rounded-full border border-card-border px-3 py-1 text-xs"
                    >
                      Keep it
                    </button>
                  </div>
                )}
                {deleteTaskId && deleteResolution && (
                  <p className="mt-2 text-xs text-muted">
                    {deleteResolution === "deleted" ? "Task deleted ✓" : "Kept — nothing changed"}
                  </p>
                )}
              </div>
              {m.role === "assistant" && cleanText && (
                <div className="flex shrink-0 gap-1">
                  {tts.supported && (
                    <button
                      onClick={() => (speakingIndex === i ? tts.stop() : replay(i, cleanText))}
                      title={speakingIndex === i ? "Stop" : "Play"}
                      className="rounded-full border border-card-border p-1.5 text-muted hover:text-foreground"
                    >
                      {speakingIndex === i ? <StopIcon /> : <SpeakerIcon />}
                    </button>
                  )}
                  <button
                    onClick={() => copyText(i, cleanText)}
                    title="Copy"
                    className="rounded-full border border-card-border p-1.5 text-muted hover:text-foreground"
                  >
                    {copiedIndex === i ? <CheckIcon /> : <CopyIcon />}
                  </button>
                  {i === lastAssistantIndex && !busy && (
                    <button
                      onClick={() => regenerate()}
                      title="Regenerate"
                      className="rounded-full border border-card-border p-1.5 text-muted hover:text-foreground"
                    >
                      <RegenIcon />
                    </button>
                  )}
                </div>
              )}
            </div>
            <span className="px-1 text-[10px] text-muted">{formatTime(m.createdAt)}</span>
          </div>
          );
        })}
        {streaming && (
          <button
            onClick={stopGenerating}
            className="rounded-full border border-card-border bg-background px-3 py-1 text-xs text-muted hover:text-foreground"
          >
            Stop generating
          </button>
        )}
       </div>
      </div>

      {error && (
        <div className="mx-auto mb-2 w-full max-w-2xl rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-500">
          {error}
        </div>
      )}

      {upload.files.length > 0 && (
        <div className="mx-auto flex w-full max-w-2xl flex-wrap gap-2 px-4 pb-2">
          {upload.files.map((f) => (
            <div key={f.localId} className="flex items-center gap-2 rounded-lg border border-card-border bg-background px-2 py-1 text-xs">
              <span className="max-w-[10rem] truncate">{f.fileName}</span>
              <span className="text-muted">{formatSize(f.sizeBytes)}</span>
              {f.status === "uploading" && <span className="text-muted">Processing…</span>}
              {f.status === "error" && <span className="text-red-500">{f.error}</span>}
              {f.status === "done" && f.result?.error && <span className="text-yellow-600">{f.result.error}</span>}
              {f.status === "done" && !f.result?.error && <span className="text-green-600">Ready</span>}
              <button onClick={() => upload.removeFile(f.localId)} className="text-muted hover:text-red-500">
                <XIcon />
              </button>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSend} className="mx-auto flex w-full max-w-2xl items-end gap-2 border-t border-card-border p-3">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) upload.addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Attach file"
          className="shrink-0 rounded-lg border border-card-border px-3 py-2 text-muted hover:text-foreground"
        >
          <PaperclipIcon />
        </button>
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            autoGrow(e.target);
          }}
          onKeyDown={handleComposerKeyDown}
          placeholder={composerPlaceholder}
          disabled={busy}
          rows={1}
          className="max-h-40 flex-1 resize-none rounded-lg border border-card-border bg-background px-3 py-2 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-accent-sage disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={busy || (!input.trim() && upload.readyAttachments.length === 0) || upload.busy}
          className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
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

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="9" width="11" height="11" rx="1.5" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  );
}

function RegenIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M21 12a9 9 0 1 1-3-6.7" strokeLinecap="round" />
      <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
