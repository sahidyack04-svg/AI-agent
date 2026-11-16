export type OrbState = "idle" | "listening" | "thinking" | "speaking" | "error";

const STATE_LABEL: Record<OrbState, string> = {
  idle: "Tap the mic to talk",
  listening: "Listening…",
  thinking: "Thinking…",
  speaking: "Speaking…",
  error: "Something went wrong",
};

export default function AiraOrb({ state, size = 220 }: { state: OrbState; size?: number }) {
  const orbAnimClass =
    state === "listening"
      ? "animate-orb-listening"
      : state === "speaking"
        ? "animate-orb-speaking"
        : state === "error"
          ? "animate-orb-error"
          : "animate-orb-idle";

  const gradient =
    state === "error"
      ? "linear-gradient(135deg, #ef4444, #f97316)"
      : "var(--accent-gradient)";

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        {state === "listening" && (
          <>
            <span className="animate-ring absolute inset-0 rounded-full border border-accent-blue" />
            <span
              className="animate-ring absolute inset-0 rounded-full border border-accent-violet"
              style={{ animationDelay: "0.6s" }}
            />
          </>
        )}

        {state === "thinking" && (
          <span
            className="absolute rounded-full animate-spin-slow"
            style={{
              width: size * 0.86,
              height: size * 0.86,
              background:
                "conic-gradient(from 0deg, transparent, rgba(255,255,255,0.65), transparent 40%)",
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
        </div>
      </div>
      <p className="text-sm text-muted">{STATE_LABEL[state]}</p>
    </div>
  );
}
