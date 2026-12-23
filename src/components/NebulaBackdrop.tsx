"use client";

import { useSettings } from "@/hooks/useSettings";

type Intensity = "off" | "low" | "medium" | "high";

const STAR_COUNT: Record<Intensity, number> = { off: 0, low: 18, medium: 36, high: 60 };
const NEBULA_COUNT: Record<Intensity, number> = { off: 0, low: 1, medium: 2, high: 3 };
const STAR_MAX_OPACITY: Record<Intensity, number> = { off: 0, low: 0.5, medium: 0.75, high: 0.9 };

const NEBULA_COLORS = [
  "rgba(81, 64, 120, 0.22)", // nebula violet
  "rgba(169, 155, 207, 0.16)", // lavender
  "rgba(140, 110, 130, 0.14)", // dusty mauve
];

// Deterministic, not Math.random() — this is a client component but still
// server-rendered for the initial HTML, so random positions would mismatch
// on hydration (same pattern CelebrationOverlay's seededItems() uses).
function seededStars(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    left: (i * 29.7) % 100,
    top: (i * 53.3) % 100,
    size: 1 + (i % 3),
    duration: (2.4 + ((i * 0.41) % 3)).toFixed(2),
    delay: ((i * 0.27) % 3).toFixed(2),
  }));
}

function seededNebulae(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    left: 10 + ((i * 38.5) % 80),
    top: 8 + ((i * 47.2) % 75),
    size: 320 + (i % 3) * 90,
    color: NEBULA_COLORS[i % NEBULA_COLORS.length],
    delay: (i * 3.2).toFixed(1),
  }));
}

/** Ambient nebula backdrop — very faint stars + drifting violet nebula
 * blobs, intensity controlled by Settings.galaxyIntensity (Theme Studio).
 * Reuses the .galaxy-bg/.galaxy-star/.galaxy-nebula CSS already defined in
 * globals.css (including its prefers-reduced-motion guard). */
export default function NebulaBackdrop() {
  const { settings } = useSettings();
  const intensity = settings.galaxyIntensity;

  if (intensity === "off") return null;

  const stars = seededStars(STAR_COUNT[intensity]);
  const nebulae = seededNebulae(NEBULA_COUNT[intensity]);
  const starMax = STAR_MAX_OPACITY[intensity];

  return (
    <div className="galaxy-bg" aria-hidden>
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
