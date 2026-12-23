"use client";

import { useActiveSeasonalTheme } from "@/hooks/useActiveSeasonalTheme";
import { useSettings } from "@/hooks/useSettings";

/** A small, original festive decoration next to the AIRA wordmark —
 * only Christmas/Diwali/Pongal have one (see SEASONAL_THEME_CONFIG's
 * `moment` field); every other theme renders nothing, leaving the
 * sidebar's existing SparkMark untouched. Gated by the AIRA Moments
 * master toggle (Settings.momentsEnabled), separate from the ambient
 * background toggles. */
export default function LogoMoment() {
  const { settings } = useSettings();
  const active = useActiveSeasonalTheme();
  const decoration = settings.momentsEnabled ? active?.config.moment?.logoDecoration : undefined;
  if (!decoration) return null;

  if (decoration === "wreath_lights") {
    const points = [0, 60, 120, 180, 240, 300];
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0">
        <circle cx="12" cy="12" r="8.5" stroke="var(--season-champagne-light)" strokeWidth="1.2" opacity="0.55" />
        {points.map((deg, i) => {
          const rad = (deg * Math.PI) / 180;
          const x = 12 + 8.5 * Math.cos(rad);
          const y = 12 + 8.5 * Math.sin(rad);
          return (
            <circle
              key={deg}
              cx={x}
              cy={y}
              r="1.5"
              fill="var(--season-champagne-light)"
              className="animate-glow-flicker"
              style={{ animationDelay: `${i * 0.3}s` }}
            />
          );
        })}
      </svg>
    );
  }

  if (decoration === "diya_glow") {
    return (
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden className="shrink-0">
        <path d="M4 14c0-2.8 3.1-4 7-4s7 1.2 7 4-3.1 4-7 4-7-1.2-7-4Z" stroke="var(--season-diya-amber)" strokeWidth="1.2" />
        <ellipse cx="11" cy="8.4" rx="2" ry="3.2" fill="var(--season-diya-amber)" opacity="0.85" className="animate-glow-flicker" />
      </svg>
    );
  }

  // pot_steam
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden className="shrink-0 overflow-visible">
      <path
        d="M5 10.5c0-1 .6-1.5 1.6-1.5h8.8c1 0 1.6.5 1.6 1.5l-1 7c-.1.8-.8 1.5-1.7 1.5H7.7c-.9 0-1.6-.7-1.7-1.5l-1-7Z"
        stroke="var(--season-kolam-gold)"
        strokeWidth="1.2"
      />
      <path
        d="M9 2.5c-.9 1.3.9 1.8-.2 3.2"
        stroke="var(--season-kolam-gold)"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.6"
        className="animate-steam"
      />
      <path
        d="M13 2.5c-.9 1.3.9 1.8-.2 3.2"
        stroke="var(--season-kolam-gold)"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.6"
        className="animate-steam"
        style={{ animationDelay: "1.1s" }}
      />
    </svg>
  );
}
