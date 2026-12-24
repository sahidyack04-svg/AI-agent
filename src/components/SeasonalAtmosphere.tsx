"use client";

import { useEffect } from "react";
import { useSettings } from "@/hooks/useSettings";
import { useActiveSeasonalTheme } from "@/hooks/useActiveSeasonalTheme";
import { applySeasonalSurface } from "@/lib/seasonalSurface";
import NebulaBackdrop from "@/components/NebulaBackdrop";
import ParticleLayer from "@/components/seasonal/ParticleLayer";
import GlowDotsLayer from "@/components/seasonal/GlowDotsLayer";
import CornerMotifLayer from "@/components/seasonal/CornerMotifLayer";
import GroundScene from "@/components/seasonal/GroundScene";

const INTENSITY_MULTIPLIER: Record<"off" | "low" | "medium" | "high", number> = {
  off: 0,
  low: 0.6,
  medium: 1,
  high: 1.5,
};
const PARTICLE_BASE: Record<"low" | "medium" | "high", number> = { low: 8, medium: 16, high: 26 };
const GLOW_BASE: Record<"low" | "medium" | "high", number> = { low: 5, medium: 9, high: 15 };

/** Orchestrates the Living Seasonal Atmosphere: resolves today's theme (or
 * a manual override, via useActiveSeasonalTheme) and layers the configured
 * decorations on top of the always-present NebulaBackdrop, so the Lavender
 * Nebula identity stays recognisable underneath every seasonal variation.
 * Mounted once at the layout root — individual pages never need to know
 * this exists.
 *
 * Two things make this an actual transformation rather than corner
 * decoration: NebulaBackdrop's full-viewport sky wash + GroundScene's
 * full-width ground silhouette (both tinted by the theme), and
 * applySeasonalSurface, which re-tints every bg-card/bg-card-secondary
 * surface app-wide from one place (see src/lib/seasonalSurface.ts) — so
 * Dashboard panels, the sidebar's active state, and chat bubbles all pick
 * up the theme without any of those components knowing this exists.
 *
 * The `key={themeId}` on the decoration group forces a fresh mount (and so
 * the seasonal-fade-in CSS animation) whenever the active theme actually
 * changes, giving celebrations "a beautiful transition into and out of"
 * each other instead of an abrupt swap. */
export default function SeasonalAtmosphere() {
  const { settings } = useSettings();
  const active = useActiveSeasonalTheme();

  useEffect(() => {
    applySeasonalSurface(active?.config.tintVar);
  }, [active?.themeId, active?.config.tintVar]);

  // The base layer never waits on the date — only the seasonal decorations
  // on top of it do, so the backdrop is never a blank flash while the
  // client-only date resolution in useActiveSeasonalTheme settles.
  if (!active) return <NebulaBackdrop />;

  const { themeId, config } = active;
  const multiplier = INTENSITY_MULTIPLIER[settings.animationIntensity];
  const tint = config.tintVar ? `var(${config.tintVar})` : undefined;

  return (
    <>
      <NebulaBackdrop tintVar={config.tintVar} />
      <div key={themeId} className="seasonal-fade-in">
        {config.ground && tint && <GroundScene shape={config.ground} color={tint} />}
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
        {config.cornerMotif && <CornerMotifLayer motif={config.cornerMotif} color={tint ?? "currentColor"} />}
      </div>
    </>
  );
}
