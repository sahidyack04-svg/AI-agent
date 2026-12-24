"use client";

import { useActiveSeasonalTheme } from "@/hooks/useActiveSeasonalTheme";
import { useSettings } from "@/hooks/useSettings";
import { daysUntilNext } from "@/lib/seasonalThemes";
import MomentGlyph from "@/components/seasonal/MomentGlyph";

/** A reusable "spotlight" dashboard card — greeting, a Christmas/New Year
 * countdown where relevant, and a small illustration — that appears for
 * ANY theme with a `moment` (Christmas, Diwali, Pongal, New Year,
 * Valentine's, Holi). One card, config-driven, rather than a bespoke
 * Christmas-only dashboard section. Renders nothing the rest of the year. */
export default function SeasonalSpotlightCard() {
  const { settings } = useSettings();
  const active = useActiveSeasonalTheme();
  const moment = settings.momentsEnabled ? active?.config.moment : undefined;
  if (!moment || !active) return null;

  const name = settings.userName?.trim() || "there";
  const greeting = moment.greeting.replace("{name}", name);

  let countdownText: string | null = null;
  if (moment.countdownTo) {
    const [, monthStr, dayStr] = active.dateKey.split("-");
    const alreadyPastTargetThisWindow =
      active.themeId === "christmas" && Number(monthStr) === moment.countdownTo.month && Number(dayStr) > moment.countdownTo.day;
    if (alreadyPastTargetThisWindow) {
      countdownText = "Hope you had a wonderful Christmas.";
    } else {
      const days = daysUntilNext(moment.countdownTo, active.dateKey);
      countdownText = days === 0 ? "It's today!" : `${days} day${days === 1 ? "" : "s"} to go`;
    }
  }

  return (
    <div className="mist-surface relative overflow-hidden px-6 py-5">
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-card-border bg-card text-foreground">
          <MomentGlyph kind={moment.widget} size={30} />
        </span>
        <div className="min-w-0">
          <p className="font-serif text-lg italic text-foreground">{active.config.label}</p>
          <p className="mt-0.5 text-sm text-text-secondary">{greeting}</p>
          {countdownText && <p className="mt-1 text-xs font-medium text-muted-gold">{countdownText}</p>}
        </div>
      </div>
    </div>
  );
}
