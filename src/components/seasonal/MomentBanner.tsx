"use client";

import { useEffect, useState } from "react";
import { useActiveSeasonalTheme } from "@/hooks/useActiveSeasonalTheme";
import { useSettings } from "@/hooks/useSettings";
import { XIcon } from "@/components/icons";

function dismissKey(dateKey: string, themeId: string) {
  return `aira-moment-dismissed-${themeId}-${dateKey}`;
}

/** A small, dismissible seasonal greeting banner — shown once per calendar
 * day while a `moment` theme (Christmas/Diwali/Pongal) is active. Never
 * full-screen, never blocks the page; dismissal is remembered in
 * localStorage per day+theme so it doesn't nag on every visit. */
export default function MomentBanner() {
  const { settings } = useSettings();
  const active = useActiveSeasonalTheme();
  const [dismissed, setDismissed] = useState(true); // hidden until we actually know

  const moment = settings.momentsEnabled ? active?.config.moment : undefined;

  useEffect(() => {
    if (!moment || !active) return;
    setDismissed(localStorage.getItem(dismissKey(active.dateKey, active.themeId)) === "1");
  }, [moment, active]);

  if (!moment || !active || dismissed) return null;

  function dismiss() {
    if (active) localStorage.setItem(dismissKey(active.dateKey, active.themeId), "1");
    setDismissed(true);
  }

  const greeting = moment.greeting.replace("{name}", settings.userName?.trim() || "there");

  return (
    <div
      role="status"
      className="animate-banner-in fixed left-1/2 top-4 z-20 w-[min(92vw,420px)] -translate-x-1/2 rounded-full border border-card-border bg-card px-4 py-2.5 shadow-lg"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-sm text-foreground">{greeting}</p>
        <button type="button" onClick={dismiss} aria-label="Dismiss greeting" className="shrink-0 rounded-full p-1 text-muted hover:text-foreground">
          <XIcon />
        </button>
      </div>
    </div>
  );
}
