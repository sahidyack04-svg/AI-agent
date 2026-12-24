"use client";

import { useState } from "react";
import { useActiveSeasonalTheme } from "@/hooks/useActiveSeasonalTheme";
import { useSettings } from "@/hooks/useSettings";
import MomentPopover from "./MomentPopover";
import MomentGlyph from "./MomentGlyph";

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
        <MomentGlyph kind={moment.widget} />
      </button>
      {open && <MomentPopover label={active.config.label} moment={moment} dateKey={active.dateKey} onClose={() => setOpen(false)} />}
    </>
  );
}
