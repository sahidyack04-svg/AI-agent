import type { ReactElement } from "react";
import type { GroundShape } from "@/lib/seasonalThemes";

function SnowHills({ color }: { color: string }) {
  return (
    <svg width="100%" height="200" viewBox="0 0 1440 200" preserveAspectRatio="none" fill="none">
      <path d="M0 160C180 110 340 190 520 140C700 95 860 170 1040 130C1220 95 1340 150 1440 120V200H0Z" fill={color} opacity="0.22" />
      <path d="M0 185C220 150 420 195 640 165C860 135 1040 190 1260 160C1360 148 1410 170 1440 160V200H0Z" fill={color} opacity="0.32" />
      {/* a few restrained pine silhouettes along the near ridge */}
      {[160, 420, 980, 1240].map((x, i) => (
        <path key={i} d={`M${x} 200 L${x + 16} ${150 - (i % 2) * 8} L${x + 32} 200Z`} fill={color} opacity="0.3" />
      ))}
    </svg>
  );
}

function WarmGlow({ color }: { color: string }) {
  return (
    <svg width="100%" height="180" viewBox="0 0 1440 180" preserveAspectRatio="none" fill="none">
      <defs>
        <radialGradient id="warm-glow-grad" cx="50%" cy="100%" r="75%">
          <stop offset="0%" stopColor={color} stopOpacity="0.4" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="warm-glow-band" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0" />
          <stop offset="100%" stopColor={color} stopOpacity="0.26" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="1440" height="180" fill="url(#warm-glow-grad)" />
      <rect x="0" y="110" width="1440" height="70" fill="url(#warm-glow-band)" />
    </svg>
  );
}

function Meadow({ color }: { color: string }) {
  const blossoms = Array.from({ length: 10 }, (_, i) => ({ x: 40 + i * 145, y: 150 + (i % 3) * 10 }));
  return (
    <svg width="100%" height="170" viewBox="0 0 1440 170" preserveAspectRatio="none" fill="none">
      <path d="M0 150C240 120 420 160 700 135C980 112 1180 155 1440 130V170H0Z" fill={color} opacity="0.2" />
      {blossoms.map((b, i) => (
        <g key={i} opacity="0.4">
          <circle cx={b.x} cy={b.y} r="3.2" fill={color} />
          <circle cx={b.x - 7} cy={b.y + 2} r="2.4" fill={color} />
          <circle cx={b.x + 7} cy={b.y + 2} r="2.4" fill={color} />
        </g>
      ))}
    </svg>
  );
}

function RainHaze({ color }: { color: string }) {
  const streaks = Array.from({ length: 18 }, (_, i) => ({ x: (i * 83) % 1440, h: 30 + (i % 4) * 10 }));
  return (
    <svg width="100%" height="190" viewBox="0 0 1440 190" preserveAspectRatio="none" fill="none">
      <rect x="0" y="100" width="1440" height="90" fill={color} opacity="0.14" />
      {streaks.map((s, i) => (
        <line key={i} x1={s.x} y1={110} x2={s.x - 6} y2={110 + s.h} stroke={color} strokeWidth="1.2" strokeLinecap="round" opacity="0.28" />
      ))}
    </svg>
  );
}

const SHAPES: Record<GroundShape, (p: { color: string }) => ReactElement> = {
  snow_hills: SnowHills,
  warm_glow: WarmGlow,
  meadow: Meadow,
  rain_haze: RainHaze,
};

/** A full-width ground silhouette pinned to the bottom of the viewport —
 * one of 4 shared, reusable shapes selected by the active theme's `ground`
 * config, colored by its tint. This is what makes a theme read as an
 * actual scene rather than a small corner decoration: it spans the whole
 * viewport width, not a 100px icon. */
export default function GroundScene({ shape, color }: { shape: GroundShape; color: string }) {
  const Shape = SHAPES[shape];
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-0 overflow-hidden">
      <Shape color={color} />
    </div>
  );
}
