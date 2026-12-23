"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/hooks/useSettings";
import { userDateKey } from "@/lib/dateKey";
import { SEASONAL_THEME_CONFIG, resolveSeasonalTheme } from "@/lib/seasonalThemes";
import NebulaBackdrop from "@/components/NebulaBackdrop";
import ParticleLayer from "@/components/seasonal/ParticleLayer";
import GlowDotsLayer from "@/components/seasonal/GlowDotsLayer";
import CornerMotifLayer from "@/components/seasonal/CornerMotifLayer";

const INTENSITY_MULTIPLIER: Record<"off" | "low" | "medium" | "high", number> = {
  off: 0,
  low: 0.6,
  medium: 1,
  high: 1.5,
};
const PARTICLE_BASE: Record<"low" | "medium" | "high", number> = { low: 8, medium: 16, high: 26 };
const GLOW_BASE: Record<"low" | "medium" | "high", number> = { low: 5, medium: 9, high: 15 };

/** Orchestrates the Living Seasonal Atmosphere: resolves today's theme (or
 * a manual override) and layers the configured decorations on top of the
 * always-present NebulaBackdrop, so the Lavender Nebula identity stays
 * recognisable underneath every seasonal variation. Mounted once at the
 * layout root — individual pages never need to know this exists. */
export default function SeasonalAtmosphere() {
  const { settings } = useSettings();
  // `new Date()` is read only after mount, never during render — reading it
  // directly in render is an unstable value during Next's static prerender
  // (and would also mismatch the server-rendered HTML on hydration), the
  // same reasoning NebulaBackdrop/ParticleLayer avoid Math.random().
  const [dateKey, setDateKey] = useState<string | null>(null);
  useEffect(() => {
    setDateKey(userDateKey(new Date(), settings.timezone));
  }, [settings.timezone]);

  // The base Lavender Nebula layer never waits on the date — only the
  // seasonal decorations on top of it do, so the backdrop is never a blank
  // flash while dateKey resolves on the client.
  if (dateKey === null) return <NebulaBackdrop />;

  const { themeId } = resolveSeasonalTheme({
    dateKey,
    settings: {
      seasonalModeEnabled: settings.seasonalModeEnabled,
      festivalDecorationsEnabled: settings.festivalDecorationsEnabled,
      manualSeasonalTheme: settings.manualSeasonalTheme,
      festivalRegion: settings.festivalRegion,
    },
  });

  const config = SEASONAL_THEME_CONFIG[themeId];
  const multiplier = INTENSITY_MULTIPLIER[settings.animationIntensity];

  return (
    <>
      <NebulaBackdrop />
      {config.particles && (
        <ParticleLayer
          shape={config.particles.shape}
          color={config.particles.color}
          count={Math.round(PARTICLE_BASE[config.particles.count] * multiplier)}
        />
      )}
      {config.glow && (
        <GlowDotsLayer
          color={config.glow.color}
          pattern={config.glow.pattern}
          count={Math.round(GLOW_BASE[config.glow.count] * multiplier)}
        />
      )}
      {config.cornerMotif && <CornerMotifLayer motif={config.cornerMotif} color={config.tintVar ? `var(${config.tintVar})` : "currentColor"} />}
    </>
  );
}
