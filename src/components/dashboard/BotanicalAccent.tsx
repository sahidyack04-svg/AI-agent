// Tasteful, inline vector celestial decoration — never a stock photo. Purely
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
        d="M15 145A110 110 0 0 0 125 35"
        stroke="var(--accent-sage)"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.2"
      />
      <circle cx="15" cy="145" r="2.6" fill="var(--accent-sage)" opacity="0.2" />
      <circle cx="62" cy="78" r="1.8" fill="var(--accent-periwinkle)" opacity="0.16" />
      <circle cx="125" cy="35" r="2.2" fill="var(--accent-lavender)" opacity="0.18" />
    </svg>
  );
}
