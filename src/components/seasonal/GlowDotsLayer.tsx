"use client";

import { usePageVisible } from "@/hooks/usePageVisible";

export type GlowPattern = "garland" | "scattered";

type GlowDotsLayerProps = {
  color: string;
  pattern: GlowPattern;
  count: number;
};

// Deterministic positions (see ParticleLayer.tsx for why — avoids a
// server/client hydration mismatch from Math.random()).
function seededGlowPoints(count: number, pattern: GlowPattern) {
  return Array.from({ length: count }, (_, i) => {
    if (pattern === "garland") {
      // A shallow hanging-string arc near the top edge — fairy lights.
      const t = count <= 1 ? 0.5 : i / (count - 1);
      const x = 4 + t * 92;
      const sway = Math.sin(t * Math.PI) * 5;
      return { x, y: 2 + sway, size: 5 + (i % 3), delay: ((i * 0.37) % 2.6).toFixed(2), duration: (1.8 + ((i * 0.29) % 1.4)).toFixed(2) };
    }
    // Scattered — biased toward the four edges so dots sit in the margins
    // around content rather than over the center where cards live.
    const edge = i % 4;
    const along = 8 + ((i * 29.3) % 84);
    const inset = 3 + ((i * 7) % 6);
    const point =
      edge === 0
        ? { x: along, y: inset } // top
        : edge === 1
          ? { x: 100 - inset, y: along } // right
          : edge === 2
            ? { x: along, y: 100 - inset } // bottom
            : { x: inset, y: along }; // left
    return { ...point, size: 4 + (i % 4), delay: ((i * 0.53) % 3).toFixed(2), duration: (2 + ((i * 0.41) % 2)).toFixed(2) };
  });
}

/** Generic warm, gently flickering glow points — powers fairy lights
 * (christmas, garland pattern) and diyas/sparkle accents (diwali, new_year,
 * scattered pattern) via color/pattern props. Fixed, aria-hidden,
 * pointer-events-none, concentrated at edges so cards/text stay clear. */
export default function GlowDotsLayer({ color, pattern, count }: GlowDotsLayerProps) {
  const visible = usePageVisible();
  if (count <= 0) return null;
  const points = seededGlowPoints(count, pattern);

  return (
    <div aria-hidden className={`seasonal-glow-field${visible ? "" : " is-paused"}`}>
      {points.map((p, i) => (
        <span
          key={i}
          className="seasonal-glow-dot"
          style={
            {
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: p.size,
              height: p.size,
              background: color,
              boxShadow: `0 0 ${p.size * 2.2}px ${color}`,
              "--glow-duration": `${p.duration}s`,
              "--glow-delay": `${p.delay}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
