"use client";

// Phase 9 — real-time, speech-to-speech Voice Mode. A sibling to
// VoiceMode.tsx, not a replacement: that file is untouched and remains the
// default experience. This component only renders when the user has
// explicitly opted in (Settings → "Real-time Voice Mode (beta)"). On any
// unrecoverable error it offers a path back to classic Voice Mode or Chat —
// it never leaves the user stuck with a dead connection.
import AiraOrb, { type OrbState } from "./AiraOrb";
import { useRealtimeVoice } from "@/hooks/useRealtimeVoice";

export default function RealtimeVoiceMode({
  conversationId,
  onSwitchToChat,
  onOpenSettings,
  onFallbackToClassic,
}: {
  conversationId: number | null;
  onSwitchToChat?: () => void;
  onOpenSettings?: () => void;
  onFallbackToClassic?: () => void;
}) {
  // Cleanup on unmount (leaving Voice Mode entirely) is handled inside the
  // hook itself — it owns the session/audio resources, so it owns tearing
  // them down too.
  const { state, lastError, reconnecting, userTranscript, assistantTranscript, connect, disconnect } = useRealtimeVoice(conversationId);

  const orbState: OrbState = state;
  const unrecoverable = state === "error";

  return (
    <div className="flex h-full flex-col rounded-2xl border border-card-border bg-card">
      <div className="border-b border-card-border px-6 py-5 text-center">
        <h2 className="font-serif text-xl italic tracking-tight text-foreground">AIRA Real-Time Voice (beta)</h2>
        <p className="mt-1 text-sm text-text-secondary">Continuous, interruptible voice conversation.</p>
      </div>

      <div className="flex flex-col items-center gap-4 px-6 py-6">
        <AiraOrb state={orbState} size={176} />

        {state === "idle" && (
          <button
            onClick={() => connect()}
            className="rounded-full bg-dark-sage px-5 py-2.5 text-sm font-medium text-white"
          >
            Start real-time conversation
          </button>
        )}

        {reconnecting && state === "connecting" && (
          <p className="text-xs text-text-muted">Connection dropped — reconnecting…</p>
        )}

        {userTranscript && (
          <p className="max-w-md text-center text-sm italic text-text-secondary">&quot;{userTranscript}&quot;</p>
        )}
        {assistantTranscript && (
          <p className="max-w-md text-center text-sm text-foreground">{assistantTranscript}</p>
        )}

        {lastError && (
          <div className="max-w-md space-y-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
            <p>{lastError}</p>
            {unrecoverable && (
              <div className="flex gap-2 pt-1">
                {onFallbackToClassic && (
                  <button
                    onClick={onFallbackToClassic}
                    className="rounded-full border border-card-border bg-background px-3 py-1 text-xs text-foreground hover:bg-light-sage"
                  >
                    Use classic Voice Mode
                  </button>
                )}
                {onSwitchToChat && (
                  <button
                    onClick={onSwitchToChat}
                    className="rounded-full border border-card-border bg-background px-3 py-1 text-xs text-foreground hover:bg-light-sage"
                  >
                    Switch to Chat
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-center gap-2.5 border-t border-card-border px-6 py-4">
        {state !== "idle" && (
          <button
            onClick={disconnect}
            className="rounded-full border border-card-border bg-background px-4 py-2 text-sm text-foreground hover:bg-light-sage"
          >
            End conversation
          </button>
        )}

        {onFallbackToClassic && (
          <button
            onClick={onFallbackToClassic}
            className="rounded-full border border-card-border bg-background px-4 py-2 text-sm text-text-secondary hover:text-foreground"
          >
            Classic Voice Mode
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
            Settings
          </button>
        )}
      </div>
    </div>
  );
}
