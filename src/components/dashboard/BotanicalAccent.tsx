// Tasteful, inline vector botanical decoration — never a stock photo. Purely
// decorative (aria-hidden, pointer-events-none) and kept subtle enough to
// never compete with real content or reduce text contrast.
export default function BotanicalAccent({
  corner,
  className = "",
}: {
  corner: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  className?: string;
}) {
  const flip = corner === "top-right" || corner === "bottom-right";
  const position: Record<typeof corner, string> = {
    "top-left": "top-0 left-0",
    "top-right": "top-0 right-0",
    "bottom-left": "bottom-0 left-0",
    "bottom-right": "bottom-0 right-0",
  } as const;

  return (
    <svg
      aria-hidden
      className={`pointer-events-none absolute ${position[corner]} ${className}`}
      style={{ transform: flip ? "scaleX(-1)" : undefined }}
      width="160"
      height="160"
      viewBox="0 0 160 160"
      fill="none"
    >
      <path
        d="M10 150C40 120 50 80 40 40C70 60 95 55 110 25"
        stroke="var(--accent-sage)"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.22"
      />
      <path
        d="M40 40C55 45 65 60 62 78"
        stroke="var(--accent-sage)"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.18"
      />
      <ellipse cx="38" cy="38" rx="9" ry="5" fill="var(--accent-sage)" opacity="0.16" transform="rotate(35 38 38)" />
      <ellipse cx="22" cy="78" rx="8" ry="4.5" fill="var(--accent-sage)" opacity="0.14" transform="rotate(-20 22 78)" />
      <ellipse cx="95" cy="48" rx="7" ry="4" fill="var(--accent-lavender)" opacity="0.16" transform="rotate(10 95 48)" />
    </svg>
  );
}
