export type MomentWidgetKind = "snow_globe" | "diya_lighting" | "pongal_pot" | "countdown_fireworks" | "heart_bloom" | "color_splash";

/** Shared icon for a given Moment widget kind — used both tiny (the
 * floating MomentWidget button) and larger (the Dashboard's
 * SeasonalSpotlightCard illustration) via the `size` prop, so the two
 * never drift into two different drawings of the same thing. */
export default function MomentGlyph({ kind, size = 20 }: { kind: MomentWidgetKind; size?: number }) {
  if (kind === "snow_globe") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="12" cy="10" r="7" />
        <path d="M7 17h10l1 4H6l1-4Z" strokeLinejoin="round" />
        <circle cx="9" cy="8" r="0.7" fill="currentColor" stroke="none" />
        <circle cx="13.5" cy="11" r="0.7" fill="currentColor" stroke="none" />
        <circle cx="10.5" cy="13" r="0.7" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (kind === "diya_lighting") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 16c0-3 3.5-4.5 8-4.5s8 1.5 8 4.5-3.5 4.5-8 4.5-8-1.5-8-4.5Z" />
        <path d="M12 11c0-2 1-3 2-4.5-2 .5-3.5-1-3-3-1.5 1.5-2.5 3.5-1 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "pongal_pot") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M6 11c0-1 .7-1.8 1.8-1.8h8.4c1.1 0 1.8.8 1.8 1.8l-1.2 8c-.1 1-1 1.8-2 1.8H9.2c-1 0-1.9-.8-2-1.8l-1.2-8Z" />
        <path d="M10 4c-1 1.8 1.2 2.2-.3 4M14 4c-1 1.8 1.2 2.2-.3 4" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "countdown_fireworks") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "heart_bloom") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M12 20.5c-6-4-9.5-7.5-9.5-11.5a5.2 5.2 0 0 1 9.5-3 5.2 5.2 0 0 1 9.5 3c0 4-3.5 7.5-9.5 11.5Z" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="7" r="1" fill="currentColor" stroke="none" />
      <circle cx="17" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="7" cy="12" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
