// Four deliberately different celestial ornaments (not the same shape
// mirrored) framing the viewport corners — fixed, aria-hidden, and never
// laid over content (the caller keeps real content in a higher stacking
// context). Violet/lavender/mauve, per the Lavender Nebula direction;
// colors come from the existing accent tokens so light/dark/auto all stay
// in harmony automatically. Opacity was originally tuned so low (0.14-0.18)
// that it read as "not rendering at all" at a glance — bumped roughly 2x
// here while staying well short of anything loud or neon.
export default function BotanicalFrame() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* top-left: a small drifting constellation, dots joined by thin lines */}
      <svg className="absolute -left-4 -top-6 opacity-[0.38]" width="290" height="290" viewBox="0 0 220 220" fill="none">
        <path d="M24 18 L58 46 L46 92 L80 118" stroke="var(--accent-periwinkle)" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M58 46 L96 34" stroke="var(--muted-purple)" strokeWidth="1.1" strokeLinecap="round" />
        <circle cx="24" cy="18" r="2.8" fill="var(--accent-periwinkle)" opacity="0.8" />
        <circle cx="58" cy="46" r="3.6" fill="var(--accent-periwinkle)" opacity="0.7" />
        <circle cx="96" cy="34" r="2.3" fill="var(--muted-purple)" opacity="0.7" />
        <circle cx="46" cy="92" r="3" fill="var(--muted-purple)" opacity="0.65" />
        <circle cx="80" cy="118" r="2.3" fill="var(--accent-periwinkle)" opacity="0.6" />
      </svg>

      {/* top-right: a soft nebula wisp — layered translucent arcs, rotated */}
      <svg className="absolute -right-10 -top-10 opacity-[0.34]" width="340" height="340" viewBox="0 0 260 260" fill="none" style={{ transform: "rotate(18deg)" }}>
        <path d="M230 30C180 55 140 95 128 150C120 190 132 220 158 236" stroke="var(--accent-lavender)" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M150 238C158 200 172 160 204 122" stroke="var(--accent-mauve)" strokeWidth="1.2" strokeLinecap="round" />
        <ellipse cx="150" cy="150" rx="46" ry="30" fill="var(--accent-lavender)" opacity="0.18" transform="rotate(30 150 150)" />
        <circle cx="206" cy="86" r="2.6" fill="var(--accent-periwinkle)" opacity="0.7" />
        <circle cx="168" cy="188" r="2.2" fill="var(--accent-mauve)" opacity="0.65" />
      </svg>

      {/* bottom-left: a tiny star cluster */}
      <svg className="absolute -left-3 -bottom-5 opacity-[0.36]" width="220" height="220" viewBox="0 0 170 170" fill="none">
        <path d="M18 158C38 134 44 108 36 80" stroke="var(--muted-purple)" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="22" cy="100" r="3" fill="var(--accent-mauve)" opacity="0.65" />
        <circle cx="34" cy="78" r="2.6" fill="var(--accent-periwinkle)" opacity="0.6" />
        <circle cx="40" cy="55" r="3.4" fill="var(--accent-champagne)" opacity="0.6" />
        <circle cx="48" cy="46" r="2" fill="var(--muted-purple)" opacity="0.55" />
        <circle cx="52" cy="60" r="1.8" fill="var(--accent-periwinkle)" opacity="0.5" />
      </svg>

      {/* bottom-right: a faint orbit ring with two stars at its ends */}
      <svg className="absolute -right-6 -bottom-8 opacity-[0.34]" width="300" height="300" viewBox="0 0 230 230" fill="none" style={{ transform: "scaleX(-1)" }}>
        <path d="M30 210A150 150 0 0 0 150 30" stroke="var(--muted-purple)" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="30" cy="210" r="3.2" fill="var(--accent-lavender)" opacity="0.6" />
        <circle cx="150" cy="30" r="2.8" fill="var(--accent-periwinkle)" opacity="0.6" />
        <circle cx="98" cy="118" r="2" fill="var(--accent-champagne)" opacity="0.5" />
      </svg>
    </div>
  );
}
