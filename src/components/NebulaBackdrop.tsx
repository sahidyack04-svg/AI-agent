"use client";

import { useSettings } from "@/hooks/useSettings";

type Intensity = "off" | "low" | "medium" | "high";

const STAR_COUNT: Record<Intensity, number> = { off: 0, low: 22, medium: 42, high: 70 };
const NEBULA_COUNT: Record<Intensity, number> = { off: 0, low: 1, medium: 2, high: 3 };
const STAR_MAX_OPACITY: Record<Intensity, number> = { off: 0, low: 0.6, medium: 0.85, high: 0.95 };

const NEBULA_COLORS = [
  "rgba(81, 64, 120, 0.34)", // nebula violet
  "rgba(169, 155, 207, 0.26)", // lavender
  "rgba(140, 110, 130, 0.22)", // dusty mauve
];

// Deterministic, not Math.random() — this is a client component but still
// server-rendered for the initial HTML, so random positions would mismatch
// on hydration (same pattern CelebrationOverlay's seededItems() uses).
function seededStars(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    left: (i * 29.7) % 100,
    top: (i * 53.3) % 100,
    size: 1.5 + (i % 3) * 0.8,
    duration: (2.4 + ((i * 0.41) % 3)).toFixed(2),
    delay: ((i * 0.27) % 3).toFixed(2),
  }));
}

function seededNebulae(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    left: 10 + ((i * 38.5) % 80),
    top: 8 + ((i * 47.2) % 75),
    size: 360 + (i % 3) * 110,
    color: NEBULA_COLORS[i % NEBULA_COLORS.length],
    delay: (i * 3.2).toFixed(1),
  }));
}

/** Ambient nebula backdrop — a full-viewport sky-wash tinted toward the
 * active theme (so the page looks different the instant it loads, not
 * just at the edges), plus the original faint stars + drifting nebula
 * blobs on top for texture. Intensity controlled by Settings.galaxyIntensity
 * (Theme Studio). Reuses the .galaxy-bg/.galaxy-star/.galaxy-nebula CSS
 * already defined in globals.css (including its prefers-reduced-motion
 * guard). `tintVar` is the active theme's own tint CSS var — omit it for
 * the plain Lavender Nebula look. */
export default function NebulaBackdrop({ tintVar }: { tintVar?: string } = {}) {
  const { settings } = useSettings();
  const intensity = settings.galaxyIntensity;

  if (intensity === "off") return null;

  const stars = seededStars(STAR_COUNT[intensity]);
  const nebulae = seededNebulae(NEBULA_COUNT[intensity]);
  const starMax = STAR_MAX_OPACITY[intensity];

  return (
    <div className="galaxy-bg" aria-hidden>
      {tintVar && (
        <div
          className="absolute inset-0"
          style={{ background: `linear-gradient(180deg, transparent 0%, var(${tintVar}) 100%)`, opacity: 0.22 }}
        />
      )}
      {nebulae.map((n, i) => (
        <span
          key={`nebula-${i}`}
          className="galaxy-nebula"
          style={{
            left: `${n.left}%`,
            top: `${n.top}%`,
            width: n.size,
            height: n.size,
            background: n.color,
            animationDelay: `${n.delay}s`,
          }}
        />
      ))}
      {stars.map((s, i) => (
        <span
          key={`star-${i}`}
          className="galaxy-star"
          style={
            {
              left: `${s.left}%`,
              top: `${s.top}%`,
              width: s.size,
              height: s.size,
              "--star-duration": `${s.duration}s`,
              "--star-delay": `${s.delay}s`,
              "--star-max": starMax,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
