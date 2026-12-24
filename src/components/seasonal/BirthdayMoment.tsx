"use client";

import { useEffect, useState } from "react";
import { useActiveSeasonalTheme } from "@/hooks/useActiveSeasonalTheme";
import { useSettings } from "@/hooks/useSettings";
import { XIcon } from "@/components/icons";

function dismissKey(dateKey: string) {
  return `aira-birthday-dismissed-${dateKey}`;
}

const CONFETTI_COLORS = ["var(--accent-lavender)", "var(--accent-champagne)", "var(--accent-periwinkle)", "var(--accent-mauve)"];

function seededConfetti(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    left: 6 + ((i * 19) % 88),
    delay: ((i * 0.09) % 0.9).toFixed(2),
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    size: 5 + (i % 3) * 2,
  }));
}
const CONFETTI = seededConfetti(10);

/**
 * An independent, additive celebration — unlike every other Moment (tied to
 * the shared seasonal theme), a birthday is personal, so it's allowed to
 * show alongside whatever calendar festival happens to be active that day
 * rather than competing with or replacing it. Never full-screen, same
 * non-intrusive contract as MomentBanner, and positioned lower so the two
 * banners can stack without overlapping if both are showing.
 */
export default function BirthdayMoment() {
  const { settings } = useSettings();
  const active = useActiveSeasonalTheme();
  const [dismissed, setDismissed] = useState(true);

  const isBirthdayToday = Boolean(settings.momentsEnabled && settings.birthday && active && active.dateKey.slice(5) === settings.birthday);

  useEffect(() => {
    if (!isBirthdayToday || !active) return;
    setDismissed(localStorage.getItem(dismissKey(active.dateKey)) === "1");
  }, [isBirthdayToday, active]);

  if (!isBirthdayToday || !active || dismissed) return null;

  function dismiss() {
    if (active) localStorage.setItem(dismissKey(active.dateKey), "1");
    setDismissed(true);
  }

  const name = settings.userName?.trim() || "there";

  return (
    <div
      role="status"
      className="animate-banner-in fixed left-1/2 top-20 z-20 w-[min(92vw,420px)] -translate-x-1/2 overflow-hidden rounded-full border border-card-border bg-card px-4 py-2.5 shadow-lg"
    >
      {CONFETTI.map((c, i) => (
        <span key={i} className="animate-sparkle-pop absolute top-1" style={{ left: `${c.left}%`, animationDelay: `${c.delay}s`, animationDuration: "1.3s" }}>
          <svg width={c.size + 4} height={c.size + 4} viewBox="0 0 24 24" fill={c.color}>
            <path d="M12 0l2 10 10 2-10 2-2 10-2-10-10-2 10-2Z" />
          </svg>
        </span>
      ))}
      <div className="relative flex items-center justify-between gap-3">
        <p className="truncate text-sm text-foreground">Happy Birthday, {name} — wishing you a wonderful day.</p>
        <button type="button" onClick={dismiss} aria-label="Dismiss birthday greeting" className="shrink-0 rounded-full p-1 text-muted hover:text-foreground">
          <XIcon />
        </button>
      </div>
    </div>
  );
}
