"use client";

import { useState } from "react";
import { useActiveSeasonalTheme } from "@/hooks/useActiveSeasonalTheme";
import { useSettings } from "@/hooks/useSettings";
import MomentPopover from "./MomentPopover";

function WidgetGlyph({ kind }: { kind: "snow_globe" | "diya_lighting" | "pongal_pot" }) {
  if (kind === "snow_globe") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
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
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 16c0-3 3.5-4.5 8-4.5s8 1.5 8 4.5-3.5 4.5-8 4.5-8-1.5-8-4.5Z" />
        <path d="M12 11c0-2 1-3 2-4.5-2 .5-3.5-1-3-3-1.5 1.5-2.5 3.5-1 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M6 11c0-1 .7-1.8 1.8-1.8h8.4c1.1 0 1.8.8 1.8 1.8l-1.2 8c-.1 1-1 1.8-2 1.8H9.2c-1 0-1.9-.8-2-1.8l-1.2-8Z" />
      <path d="M10 4c-1 1.8 1.2 2.2-.3 4M14 4c-1 1.8 1.2 2.2-.3 4" strokeLinecap="round" />
    </svg>
  );
}

/** One small floating corner affordance — only rendered when the active
 * seasonal theme has a `moment` (Christmas/Diwali/Pongal) and the user
 * hasn't turned AIRA Moments off. Clicking opens the bounded, dismissible
 * MomentPopover — never a full-screen takeover. */
export default function MomentWidget() {
  const { settings } = useSettings();
  const active = useActiveSeasonalTheme();
  const [open, setOpen] = useState(false);

  const moment = settings.momentsEnabled ? active?.config.moment : undefined;
  if (!moment || !active) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close AIRA Moment" : `Open AIRA's ${active.config.label} moment`}
        aria-expanded={open}
        className="fixed bottom-5 right-5 z-20 flex h-12 w-12 items-center justify-center rounded-full border border-card-border bg-card text-foreground shadow-lg transition-transform hover:scale-105"
        style={{ boxShadow: `0 6px 24px -10px var(${active.config.tintVar ?? "--accent-sage"})` }}
      >
        <WidgetGlyph kind={moment.widget} />
      </button>
      {open && <MomentPopover label={active.config.label} moment={moment} onClose={() => setOpen(false)} />}
    </>
  );
}
