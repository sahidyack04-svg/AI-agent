"use client";

import { usePageVisible } from "@/hooks/usePageVisible";

export type ParticleShape = "snow" | "petal" | "leaf" | "rain";

type ParticleLayerProps = {
  shape: ParticleShape;
  color: string;
  count: number;
  /** Fall duration range in seconds. */
  speedRange?: [number, number];
};

// Deterministic, not Math.random() — same reasoning as NebulaBackdrop's
// seededStars()/CelebrationOverlay's seededItems(): this is a client
// component but still server-rendered for the initial HTML, so random
// positions would mismatch on hydration.
function seededParticles(count: number, speedRange: [number, number]) {
  const [minDuration, maxDuration] = speedRange;
  return Array.from({ length: count }, (_, i) => ({
    left: (i * 23.7) % 100,
    duration: (minDuration + ((i * 0.63) % (maxDuration - minDuration))).toFixed(2),
    delay: ((i * 0.91) % maxDuration).toFixed(2),
    drift: Math.round(((i % 5) - 2) * 14), // px of horizontal sway, -28..28
    size: 4 + (i % 4),
  }));
}

const SHAPE_DEFAULTS: Record<ParticleShape, { speedRange: [number, number]; rotate: [number, number]; radius: string; aspect: number }> = {
  snow: { speedRange: [9, 16], rotate: [0, 40], radius: "50%", aspect: 1 },
  rain: { speedRange: [1.4, 2.4], rotate: [8, 12], radius: "2px", aspect: 6 },
  petal: { speedRange: [8, 14], rotate: [0, 220], radius: "40% 60% 60% 40%", aspect: 1.4 },
  leaf: { speedRange: [8, 15], rotate: [0, 260], radius: "0% 70% 0% 70%", aspect: 1.2 },
};

/** Generic falling/drifting ambient particle field — powers snow (winter,
 * christmas), petals (spring), leaves (autumn), and rain (monsoon) via
 * shape/color props rather than one bespoke component per season. Fixed,
 * aria-hidden, pointer-events-none, and paused (not unmounted) while the
 * tab is hidden; reduced-motion is handled by the shared CSS guard in
 * globals.css. */
export default function ParticleLayer({ shape, color, count, speedRange }: ParticleLayerProps) {
  const visible = usePageVisible();
  const defaults = SHAPE_DEFAULTS[shape];
  const particles = seededParticles(count, speedRange ?? defaults.speedRange);

  if (count <= 0) return null;

  return (
    <div aria-hidden className={`seasonal-particle-field${visible ? "" : " is-paused"}`}>
      {particles.map((p, i) => {
        const elongated = p.size * defaults.aspect;
        // Rain is a thin, tall streak; every other shape is squat and wide.
        const width = shape === "rain" ? p.size * 0.35 : elongated;
        const height = shape === "rain" ? elongated : p.size;
        return (
          <span
            key={i}
            className="seasonal-particle"
            style={
              {
                left: `${p.left}%`,
                width,
                height,
                background: color,
                borderRadius: defaults.radius,
                "--fall-duration": `${p.duration}s`,
                "--fall-delay": `${p.delay}s`,
                "--fall-drift": `${p.drift}px`,
                "--fall-rotate-start": `${defaults.rotate[0]}deg`,
                "--fall-rotate-end": `${defaults.rotate[1]}deg`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
