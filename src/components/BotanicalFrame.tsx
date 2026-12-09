// Four deliberately different leaf ornaments (not the same shape mirrored)
// framing the viewport corners — fixed, low-opacity, aria-hidden, and never
// laid over content (the caller keeps real content in a higher stacking
// context). Metallic bronze/gold/copper/sage, per the Forest Luxury Botanical
// direction; colors come from the existing accent tokens so light/dark/auto
// all stay in harmony automatically.
export default function BotanicalFrame() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* top-left: drooping fern-like branch */}
      <svg className="absolute -left-4 -top-6 opacity-[0.16]" width="220" height="220" viewBox="0 0 220 220" fill="none">
        <path d="M20 10c10 40 5 70-15 95" stroke="var(--muted-gold)" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M18 35c18 4 30 16 28 34" stroke="var(--accent-sage)" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M10 65c16 2 26 13 24 30" stroke="var(--accent-sage)" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M2 95c14 0 23 10 21 25" stroke="var(--muted-gold)" strokeWidth="1" strokeLinecap="round" />
        <ellipse cx="44" cy="40" rx="10" ry="5" fill="var(--accent-sage)" opacity="0.5" transform="rotate(40 44 40)" />
        <ellipse cx="32" cy="72" rx="9" ry="4.5" fill="var(--muted-gold)" opacity="0.45" transform="rotate(25 32 72)" />
        <ellipse cx="20" cy="105" rx="8" ry="4" fill="var(--accent-sage)" opacity="0.4" transform="rotate(15 20 105)" />
      </svg>

      {/* top-right: single large oversized leaf, rotated */}
      <svg className="absolute -right-10 -top-10 opacity-[0.14]" width="260" height="260" viewBox="0 0 260 260" fill="none" style={{ transform: "rotate(18deg)" }}>
        <path d="M230 30C170 50 120 100 110 170C105 205 120 230 150 240C150 190 170 140 210 100C235 75 240 50 230 30Z" stroke="var(--accent-lavender)" strokeWidth="1.3" />
        <path d="M150 238C155 190 175 140 215 98" stroke="var(--accent-lavender)" strokeWidth="1" strokeLinecap="round" />
        <path d="M140 175c12-6 26-8 36-4" stroke="var(--muted-gold)" strokeWidth="0.9" strokeLinecap="round" />
        <path d="M125 205c12-4 24-4 34 0" stroke="var(--muted-gold)" strokeWidth="0.9" strokeLinecap="round" />
      </svg>

      {/* bottom-left: small sage sprig with berries */}
      <svg className="absolute -left-3 -bottom-5 opacity-[0.15]" width="170" height="170" viewBox="0 0 170 170" fill="none">
        <path d="M10 160c25-30 35-60 28-95" stroke="var(--accent-sage)" strokeWidth="1.2" strokeLinecap="round" />
        <ellipse cx="22" cy="100" rx="7" ry="11" fill="var(--accent-sage)" opacity="0.45" transform="rotate(-25 22 100)" />
        <ellipse cx="34" cy="78" rx="6" ry="9.5" fill="var(--accent-sage)" opacity="0.4" transform="rotate(-10 34 78)" />
        <circle cx="40" cy="55" r="3.5" fill="var(--muted-gold)" opacity="0.55" />
        <circle cx="48" cy="46" r="3" fill="var(--muted-gold)" opacity="0.5" />
        <circle cx="52" cy="60" r="2.6" fill="var(--accent-lavender)" opacity="0.45" />
      </svg>

      {/* bottom-right: layered olive-branch, alternating leaves */}
      <svg className="absolute -right-6 -bottom-8 opacity-[0.15]" width="230" height="230" viewBox="0 0 230 230" fill="none" style={{ transform: "scaleX(-1)" }}>
        <path d="M20 210C60 190 90 160 100 115C108 80 100 45 75 15" stroke="var(--muted-gold)" strokeWidth="1.3" strokeLinecap="round" />
        <ellipse cx="88" cy="150" rx="11" ry="5.5" fill="var(--accent-lavender)" opacity="0.4" transform="rotate(-35 88 150)" />
        <ellipse cx="98" cy="120" rx="10" ry="5" fill="var(--accent-sage)" opacity="0.4" transform="rotate(-20 98 120)" />
        <ellipse cx="97" cy="88" rx="9" ry="4.6" fill="var(--accent-lavender)" opacity="0.4" transform="rotate(10 97 88)" />
        <ellipse cx="85" cy="55" rx="8" ry="4.2" fill="var(--accent-sage)" opacity="0.4" transform="rotate(30 85 55)" />
      </svg>
    </div>
  );
}
