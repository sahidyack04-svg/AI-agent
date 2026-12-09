"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import AiraOrb, { type OrbState } from "./AiraOrb";
import { useChat } from "@/hooks/useChat";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import type { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { parseReminderMarker, parseTaskDeleteMarker } from "@/lib/reminderMarker";
import MessageContent from "@/components/MessageContent";

// Both markers are display-only here (no confirm/cancel buttons in Voice
// Mode) — same reasoning as the reminder marker already had: the same
// message is visible in Chat Mode, sharing conversation history, where the
// real confirm/cancel buttons live.
function stripActionMarkers(text: string): string {
  return parseTaskDeleteMarker(parseReminderMarker(text).cleanText).cleanText;
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export default function VoiceMode({
  conversationId,
  tts,
  speechLang,
  onSwitchToChat,
  onOpenSettings,
}: {
  conversationId: number | null;
  tts: ReturnType<typeof useSpeechSynthesis>;
  speechLang: string;
  onSwitchToChat?: () => void;
  onOpenSettings?: () => void;
}) {
  const [sttSupported, setSttSupported] = useState(true);
  const { messages, loading, streaming, busy, error, sendMessage, stopGenerating } = useChat(
    conversationId,
    (finalText) => {
      tts.speak(stripActionMarkers(finalText));
    },
    "voice",
  );
  // Recognized speech lands here for review/editing rather than being sent
  // immediately — the user confirms (or corrects) what AIRA heard before it
  // goes to the conversation.
  const [draft, setDraft] = useState<string | null>(null);
  const [draftLowConfidence, setDraftLowConfidence] = useState(false);
  const stt = useSpeechRecognition((text, lowConfidence) => {
    setDraft(text);
    setDraftLowConfidence(lowConfidence);
  }, speechLang);
  const transcriptRef = useRef<HTMLDivElement>(null);

  function sendDraft() {
    if (draft?.trim()) sendMessage(draft.trim());
    setDraft(null);
    setDraftLowConfidence(false);
  }

  function discardDraft() {
    setDraft(null);
    setDraftLowConfidence(false);
  }

  useEffect(() => {
    setSttSupported(stt.supported);
  }, [stt.supported]);

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, stt.interimTranscript]);

  const voiceTurns = useMemo(
    () =>
      messages.map((m, i) => ({
        ...m,
        content: stripActionMarkers(m.content),
        index: i,
      })),
    [messages],
  );

  const orbState: OrbState = stt.error || tts.error || error
    ? "error"
    : stt.listening
      ? "listening"
      : loading
        ? "thinking"
        : tts.speaking
          ? tts.paused
            ? "paused"
            : "speaking"
          : "idle";

  function handleMicClick() {
    if (tts.speaking) tts.stop();
    if (stt.listening) {
      stt.stop();
    } else {
      stt.start();
    }
  }

  function handleEndConversation() {
    if (stt.listening) stt.stop();
    if (tts.speaking) tts.stop();
    setDraft(null);
  }

  const errorMessage = stt.error ?? tts.error ?? error;

  return (
    <div className="flex h-full flex-col rounded-2xl border border-card-border bg-card">
      {/* Top area */}
      <div className="border-b border-card-border px-6 py-5 text-center">
        <h2 className="font-serif text-xl italic tracking-tight text-foreground">AIRA Voice Assistant</h2>
        <p className="mt-1 text-sm text-text-secondary">Talk naturally. Think clearly. Learn better.</p>
        <p className="mt-2 text-[11px] text-text-muted">
          Microphone: {sttSupported ? "ready" : "unavailable in this browser"}
        </p>
      </div>

      {/* Central area */}
      <div className="flex flex-col items-center gap-4 px-6 py-6">
        <AiraOrb state={orbState} size={176} />

        {stt.listening && stt.interimTranscript && (
          <p className="max-w-md text-center text-sm italic text-text-secondary">
            &quot;{stt.interimTranscript}&quot;
          </p>
        )}

        {draft !== null && (
          <div className="w-full max-w-md rounded-xl border border-card-border bg-background p-3">
            <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-text-muted">
              AIRA heard this — edit if needed, then send
            </p>
            {draftLowConfidence && (
              <p className="mb-1.5 text-[11px] text-yellow-700">
                Not fully confident this was heard correctly — please check it before sending.
              </p>
            )}
            <textarea
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendDraft();
                }
              }}
              rows={2}
              className="w-full resize-none rounded-lg border border-card-border bg-card px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-accent-sage"
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                onClick={discardDraft}
                className="rounded-full border border-card-border px-3 py-1 text-xs text-text-secondary hover:text-foreground"
              >
                Discard
              </button>
              <button
                onClick={sendDraft}
                disabled={!draft.trim()}
                className="rounded-full bg-dark-sage px-3.5 py-1 text-xs font-medium text-white disabled:opacity-50"
              >
                Send
              </button>
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="max-w-md rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
            {errorMessage}
          </div>
        )}

        {!sttSupported && (
          <div className="max-w-md rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-700">
            Speech recognition isn&apos;t supported in this browser. Try Chrome or Edge, or switch to Chat
            Mode to type instead.
          </div>
        )}
      </div>

      {/* Transcript */}
      <div ref={transcriptRef} className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
        {voiceTurns.length === 0 ? (
          <p className="text-center text-sm text-text-muted">
            Tap the microphone and say something to begin.
          </p>
        ) : (
          <div className="mx-auto flex max-w-xl flex-col gap-3">
            {voiceTurns.map((m) => (
              <div
                key={m.index}
                className={`flex max-w-[85%] flex-col gap-1 ${m.role === "user" ? "ml-auto items-end" : "items-start"}`}
              >
                <div
                  className={`rounded-xl px-3.5 py-2 text-sm leading-relaxed border border-card-border ${
                    m.role === "user" ? "bg-pale-lavender text-foreground" : "bg-card-secondary text-foreground"
                  }`}
                >
                  {m.content ? <MessageContent text={m.content} /> : loading && m.index === messages.length - 1 ? "…" : ""}
                </div>
                <span className="px-1 text-[10px] text-text-muted">{formatTime(m.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom controls */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-card-border px-6 py-4">
        <button
          onClick={handleMicClick}
          disabled={!sttSupported || draft !== null}
          aria-pressed={stt.listening}
          className={`flex h-14 w-14 items-center justify-center rounded-full text-white shadow-md transition-transform active:scale-95 disabled:opacity-40 ${
            stt.listening ? "bg-red-500" : "bg-dark-sage"
          }`}
          title={draft !== null ? "Send or discard the recognized text first" : stt.listening ? "Stop listening" : "Start listening"}
        >
          <MicIcon />
        </button>

        {(streaming || loading) && (
          <button
            onClick={stopGenerating}
            className="rounded-full border border-card-border bg-background px-4 py-2 text-sm text-foreground hover:bg-light-sage"
          >
            Stop
          </button>
        )}

        {tts.speaking && (
          <button
            onClick={tts.togglePause}
            className="rounded-full border border-card-border bg-background px-4 py-2 text-sm text-foreground hover:bg-light-sage"
          >
            {tts.paused ? "Resume" : "Pause"}
          </button>
        )}

        {(stt.listening || tts.speaking) && (
          <button
            onClick={handleEndConversation}
            className="rounded-full border border-card-border bg-background px-4 py-2 text-sm text-foreground hover:bg-light-sage"
          >
            End conversation
          </button>
        )}

        {!busy && !tts.speaking && voiceTurns.length > 0 && (
          <button
            onClick={() => {
              const last = [...voiceTurns].reverse().find((m) => m.role === "assistant");
              if (last?.content) tts.speak(last.content);
            }}
            className="rounded-full border border-card-border bg-background px-4 py-2 text-sm text-foreground hover:bg-light-sage"
            title="Replay last response"
          >
            Replay
          </button>
        )}

        {onSwitchToChat && (
          <button
            onClick={onSwitchToChat}
            className="rounded-full border border-card-border bg-background px-4 py-2 text-sm text-text-secondary hover:text-foreground"
          >
            Switch to Chat
          </button>
        )}

        {onOpenSettings && (
          <button
            onClick={onOpenSettings}
            className="rounded-full border border-card-border bg-background px-3 py-2 text-sm text-text-secondary hover:text-foreground"
            title="Voice settings"
          >
            <SettingsIcon />
          </button>
        )}
      </div>
    </div>
  );
}

function MicIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" strokeLinecap="round" />
      <line x1="12" y1="19" x2="12" y2="23" strokeLinecap="round" />
      <line x1="8" y1="23" x2="16" y2="23" strokeLinecap="round" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
