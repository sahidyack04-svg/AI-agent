"use client";

import { useEffect, useState } from "react";
import { useSettings } from "./useSettings";
import { userDateKey } from "@/lib/dateKey";
import { resolveSeasonalTheme, SEASONAL_THEME_CONFIG, type SeasonalThemeConfig, type SeasonalThemeId } from "@/lib/seasonalThemes";

/**
 * Shared resolver for every component that needs to know "what's the
 * active seasonal theme right now" — SeasonalAtmosphere, LogoMoment,
 * MomentWidget, MomentBanner, and ChatMode's composer touch all read from
 * this instead of each re-deriving it.
 *
 * `new Date()` is only read inside useEffect, never during render — reading
 * it directly in render is an unstable value during Next's static
 * prerender (and would mismatch the server-rendered HTML on hydration too),
 * the same reasoning NebulaBackdrop/ParticleLayer avoid Math.random(). This
 * resolves to null until the first client-side effect runs.
 */
export function useActiveSeasonalTheme(): { themeId: SeasonalThemeId; config: SeasonalThemeConfig; dateKey: string } | null {
  const { settings } = useSettings();
  const [dateKey, setDateKey] = useState<string | null>(null);

  useEffect(() => {
    setDateKey(userDateKey(new Date(), settings.timezone));
  }, [settings.timezone]);

  if (dateKey === null) return null;

  const { themeId } = resolveSeasonalTheme({
    dateKey,
    settings: {
      seasonalModeEnabled: settings.seasonalModeEnabled,
      festivalDecorationsEnabled: settings.festivalDecorationsEnabled,
      manualSeasonalTheme: settings.manualSeasonalTheme,
      festivalRegion: settings.festivalRegion,
    },
  });

  return { themeId, config: SEASONAL_THEME_CONFIG[themeId], dateKey };
}
