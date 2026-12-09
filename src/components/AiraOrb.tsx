// "connecting" and "interrupted" are Phase 9 additions for RealtimeVoiceMode
// only — driven by real Gemini Live connection/VAD events (see
// useRealtimeVoice.ts), never simulated. Classic VoiceMode's own orbState
// derivation never produces these two, so its visuals are unchanged.
export type OrbState = "idle" | "listening" | "thinking" | "speaking" | "paused" | "error" | "connecting" | "interrupted";

const STATE_LABEL: Record<OrbState, string> = {
  idle: "Tap to start speaking",
  listening: "I'm listening...",
  thinking: "Thinking...",
  speaking: "AIRA is responding...",
  paused: "Voice paused",
  error: "Something went wrong",
  connecting: "Connecting...",
  interrupted: "Go ahead...",
};

export default function AiraOrb({ state, size = 220 }: { state: OrbState; size?: number }) {
  const orbAnimClass =
    state === "listening"
      ? "animate-orb-listening"
      : state === "speaking"
        ? "animate-orb-speaking"
        : state === "error"
          ? "animate-orb-error"
          : state === "paused"
            ? ""
            : state === "connecting"
              ? "animate-orb-connecting"
              : state === "interrupted"
                ? "animate-orb-interrupted"
                : "animate-orb-idle";

  const gradient =
    state === "error"
      ? "linear-gradient(135deg, #c0604f, #d8a06a)"
      : "linear-gradient(135deg, var(--deep-sage), var(--accent-sage))";

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size, maxWidth: "100%" }}
      >
        {/* champagne-gold ambient glow */}
        <span
          className="absolute rounded-full"
          style={{
            width: size,
            height: size,
            background: "radial-gradient(circle, color-mix(in srgb, var(--accent-champagne) 55%, transparent), transparent 70%)",
            filter: "blur(10px)",
            opacity: state === "idle" || state === "paused" ? 0.5 : 0.85,
            transition: "opacity 0.4s ease",
          }}
        />

        {/* thin lavender outer ring */}
        <span
          className="absolute rounded-full border"
          style={{
            width: size * 0.92,
            height: size * 0.92,
            borderColor: "var(--accent-lavender)",
            borderWidth: 1.5,
            opacity: 0.6,
          }}
        />

        {state === "listening" && (
          <>
            <span className="animate-ring absolute inset-0 rounded-full border border-accent-sage" />
            <span
              className="animate-ring absolute inset-0 rounded-full border border-accent-lavender"
              style={{ animationDelay: "0.6s" }}
            />
          </>
        )}

        {(state === "thinking" || state === "connecting") && (
          <span
            className="absolute rounded-full animate-spin-slow"
            style={{
              width: size * 0.86,
              height: size * 0.86,
              background:
                "conic-gradient(from 0deg, transparent, color-mix(in srgb, var(--accent-champagne) 80%, white), transparent 40%)",
              mask: "radial-gradient(farthest-side, transparent calc(100% - 6px), #000 calc(100% - 5px))",
            }}
          />
        )}

        <div
          className={`relative rounded-full ${orbAnimClass}`}
          style={{
            width: size * 0.72,
            height: size * 0.72,
            background: gradient,
            opacity: state === "paused" ? 0.65 : 1,
          }}
        >
          {state === "speaking" && (
            <div className="absolute inset-0 flex items-center justify-center gap-1.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className="animate-wave-bar w-1.5 rounded-full bg-white/90"
                  style={{ height: "40%", animationDelay: `${i * 0.12}s` }}
                />
              ))}
            </div>
          )}

          {state === "paused" && (
            <div className="absolute inset-0 flex items-center justify-center gap-1.5">
              <span className="h-[32%] w-1.5 rounded-full bg-white/85" />
              <span className="h-[32%] w-1.5 rounded-full bg-white/85" />
            </div>
          )}

          {(state === "idle" || state === "error") && (
            <div className="absolute inset-0 flex items-center justify-center">
              <MicGlyph error={state === "error"} />
            </div>
          )}
        </div>
      </div>
      <p className="text-sm text-text-secondary">{STATE_LABEL[state]}</p>
    </div>
  );
}

function MicGlyph({ error }: { error: boolean }) {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke={error ? "#ffffff" : "rgba(255,255,255,0.9)"}
      strokeWidth="2"
    >
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" strokeLinecap="round" />
      <line x1="12" y1="19" x2="12" y2="23" strokeLinecap="round" />
      <line x1="8" y1="23" x2="16" y2="23" strokeLinecap="round" />
    </svg>
  );
}
