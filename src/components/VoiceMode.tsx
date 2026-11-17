"use client";

import { useEffect, useMemo, useState } from "react";
import AiraOrb, { type OrbState } from "./AiraOrb";
import { useChat } from "@/hooks/useChat";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import type { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { parseReminderMarker } from "@/lib/reminderMarker";

export default function VoiceMode({
  conversationId,
  tts,
  speechLang,
}: {
  conversationId: number | null;
  tts: ReturnType<typeof useSpeechSynthesis>;
  speechLang: string;
}) {
  const [sttSupported, setSttSupported] = useState(true);
  const { messages, loading, streaming, busy, error, sendMessage, stopGenerating } = useChat(
    conversationId,
    (finalText) => {
      tts.speak(parseReminderMarker(finalText).cleanText);
    },
  );
  const stt = useSpeechRecognition((text) => {
    sendMessage(text);
  }, speechLang);

  useEffect(() => {
    setSttSupported(stt.supported);
  }, [stt.supported]);

  const lastAssistantRaw = useMemo(
    () => [...messages].reverse().find((m) => m.role === "assistant"),
    [messages],
  );
  const lastAssistant = useMemo(
    () =>
      lastAssistantRaw
        ? { ...lastAssistantRaw, content: parseReminderMarker(lastAssistantRaw.content).cleanText }
        : undefined,
    [lastAssistantRaw],
  );
  const lastUser = useMemo(
    () => [...messages].reverse().find((m) => m.role === "user"),
    [messages],
  );

  const orbState: OrbState = stt.error || tts.error || error
    ? "error"
    : stt.listening
      ? "listening"
      : loading
        ? "thinking"
        : tts.speaking
          ? "speaking"
          : "idle";

  const statusText: Record<OrbState, string> = {
    idle: "Tap to talk",
    listening: "Listening...",
    thinking: "Thinking...",
    speaking: "Speaking...",
    error: "Something went wrong",
  };

  function handleMicClick() {
    if (tts.speaking) tts.stop();
    if (stt.listening) {
      stt.stop();
    } else {
      stt.start();
    }
  }

  const errorMessage = stt.error ?? tts.error ?? error;

  return (
    <div className="flex h-full flex-col items-center justify-center gap-8 rounded-2xl border border-card-border bg-card px-6 py-10 text-center">
      <div>
        <h2 className="text-xl font-semibold">Hi! I&apos;m AIRA.</h2>
        <p className="mt-1 text-sm text-muted">What would you like to know today?</p>
      </div>

      <AiraOrb state={orbState} />
      <p className="-mt-6 text-sm text-muted">{statusText[orbState]}</p>

      <div className="min-h-[3.5rem] max-w-md space-y-1">
        {stt.listening && stt.interimTranscript && (
          <p className="text-sm italic text-muted">&quot;{stt.interimTranscript}&quot;</p>
        )}
        {!stt.listening && lastUser && (
          <p className="text-xs text-muted">You said: &quot;{lastUser.content}&quot;</p>
        )}
        {lastAssistant?.content && <p className="text-sm">{lastAssistant.content}</p>}
      </div>

      {errorMessage && (
        <div className="max-w-md rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
          {errorMessage}
        </div>
      )}

      {!sttSupported && (
        <div className="max-w-md rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-600">
          Speech recognition isn&apos;t supported in this browser. Try Chrome or Edge, or switch to Chat
          Mode to type instead.
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          onClick={handleMicClick}
          disabled={!sttSupported}
          aria-pressed={stt.listening}
          className={`flex h-16 w-16 items-center justify-center rounded-full text-white shadow-lg transition-transform active:scale-95 disabled:opacity-40 ${
            stt.listening ? "bg-red-500" : "bg-gradient-to-br from-accent-blue to-accent-violet"
          }`}
          title={stt.listening ? "Stop listening" : "Start listening"}
        >
          <MicIcon />
        </button>

        {(streaming || loading) && (
          <button
            onClick={stopGenerating}
            className="rounded-full border border-card-border bg-background px-4 py-2 text-sm text-foreground hover:bg-card"
          >
            Stop
          </button>
        )}

        {tts.speaking && (
          <>
            <button
              onClick={tts.togglePause}
              className="rounded-full border border-card-border bg-background px-4 py-2 text-sm text-foreground hover:bg-card"
            >
              {tts.paused ? "Resume" : "Pause"}
            </button>
            <button
              onClick={tts.stop}
              className="rounded-full border border-card-border bg-background px-4 py-2 text-sm text-foreground hover:bg-card"
            >
              Stop speaking
            </button>
          </>
        )}

        {!busy && !tts.speaking && lastAssistant?.content && (
          <button
            onClick={() => tts.speak(lastAssistant.content)}
            className="rounded-full border border-card-border bg-background px-4 py-2 text-sm text-foreground hover:bg-card"
            title="Replay last response"
          >
            Replay
          </button>
        )}
      </div>
    </div>
  );
}

function MicIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" strokeLinecap="round" />
      <line x1="12" y1="19" x2="12" y2="23" strokeLinecap="round" />
      <line x1="8" y1="23" x2="16" y2="23" strokeLinecap="round" />
    </svg>
  );
}
