import { parseDateKey } from "./dateKey";

export type SeasonalThemeId =
  | "default"
  | "winter"
  | "christmas"
  | "new_year"
  | "spring"
  | "summer"
  | "monsoon"
  | "autumn"
  | "diwali"
  | "pongal";

export const SEASONAL_THEME_IDS: SeasonalThemeId[] = [
  "default",
  "winter",
  "christmas",
  "new_year",
  "spring",
  "summer",
  "monsoon",
  "autumn",
  "diwali",
  "pongal",
];

// The slice of Settings this module actually needs — kept separate from the
// full (client-only) useSettings() Settings type so this file stays plain,
// dependency-free, and importable from the node:test-runner scripts.
export type SeasonalSettingsSlice = {
  seasonalModeEnabled: boolean;
  festivalDecorationsEnabled: boolean;
  manualSeasonalTheme: string | null; // null/"auto" = automatic; "default" = force plain; else a SeasonalThemeId
  festivalRegion: string | null; // null/"everywhere" = include India-specific festivals; "global" = Christmas/New Year/seasons only
};

type ParticleShape = "snow" | "petal" | "leaf" | "rain";
type LayerCount = "low" | "medium" | "high";
type GlowPattern = "garland" | "scattered";
export type CornerMotif = "snow_branch" | "kolam" | "sugarcane" | "blossom_branch" | "sun_leaf";

export type SeasonalThemeConfig = {
  label: string;
  particles?: { shape: ParticleShape; color: string; count: LayerCount; speed: "slow" | "medium" | "fast" };
  glow?: { color: string; pattern: GlowPattern; count: LayerCount };
  cornerMotif?: CornerMotif;
  /** CSS custom property carrying this theme's subtle overlay tint. */
  tintVar?: string;
};

// One config entry per theme — this table (plus the three generic layer
// components it configures) IS the "reusable engine": adding a new seasonal
// theme later means adding one entry here, not new bespoke components.
export const SEASONAL_THEME_CONFIG: Record<SeasonalThemeId, SeasonalThemeConfig> = {
  default: { label: "Lavender Nebula" },
  winter: {
    label: "Winter",
    particles: { shape: "snow", color: "var(--season-icy-blue)", count: "medium", speed: "slow" },
    cornerMotif: "snow_branch",
    tintVar: "--season-icy-blue",
  },
  christmas: {
    label: "Christmas",
    particles: { shape: "snow", color: "var(--season-icy-blue)", count: "medium", speed: "slow" },
    glow: { color: "var(--season-champagne-light)", pattern: "garland", count: "medium" },
    cornerMotif: "snow_branch",
    tintVar: "--season-champagne-light",
  },
  new_year: {
    label: "New Year",
    glow: { color: "var(--season-champagne-light)", pattern: "scattered", count: "low" },
    tintVar: "--season-champagne-light",
  },
  spring: {
    label: "Spring",
    particles: { shape: "petal", color: "var(--season-blossom-pink)", count: "low", speed: "medium" },
    cornerMotif: "blossom_branch",
    tintVar: "--season-blossom-pink",
  },
  summer: {
    label: "Summer",
    cornerMotif: "sun_leaf",
    tintVar: "--season-leaf-amber",
  },
  monsoon: {
    label: "Monsoon",
    particles: { shape: "rain", color: "var(--season-rain-blue)", count: "medium", speed: "fast" },
    tintVar: "--season-rain-blue",
  },
  autumn: {
    label: "Autumn",
    particles: { shape: "leaf", color: "var(--season-leaf-amber)", count: "low", speed: "medium" },
    cornerMotif: "sun_leaf",
    tintVar: "--season-leaf-amber",
  },
  diwali: {
    label: "Diwali",
    glow: { color: "var(--season-diya-amber)", pattern: "scattered", count: "medium" },
    cornerMotif: "kolam",
    tintVar: "--season-diya-amber",
  },
  pongal: {
    label: "Pongal",
    glow: { color: "var(--season-kolam-gold)", pattern: "scattered", count: "low" },
    cornerMotif: "sugarcane",
    tintVar: "--season-kolam-gold",
  },
};

/**
 * Real calendar dates for the two festivals whose date isn't a fixed
 * month/day. Diwali follows the lunisolar calendar (date genuinely moves
 * year to year); Pongal is tied to the Tamil solar new year, which is
 * effectively fixed in mid-January on the Gregorian calendar but is still
 * looked up rather than hardcoded into the date logic below, so both
 * festivals are maintained the same way. These are sourced from public
 * festival calendars — verify against a current panchang and extend this
 * table before each new year; do not compute these astronomically.
 */
export const FESTIVAL_DATES: Record<number, { diwali?: string; pongal?: string }> = {
  2025: { diwali: "2025-10-20", pongal: "2025-01-14" },
  2026: { diwali: "2026-11-08", pongal: "2026-01-14" },
  2027: { diwali: "2027-10-29", pongal: "2027-01-14" },
  2028: { diwali: "2028-10-17", pongal: "2028-01-14" },
  2029: { diwali: "2029-11-05", pongal: "2029-01-14" },
};

function daysBetween(aKey: string, bKey: string): number {
  const a = parseDateKey(aKey).getTime();
  const b = parseDateKey(bKey).getTime();
  return Math.round((b - a) / 86_400_000);
}

const MANUAL_THEME_SET = new Set<string>(SEASONAL_THEME_IDS);

/**
 * Pure date -> theme resolver. Takes an explicit "YYYY-MM-DD" dateKey
 * (callers pass userDateKey(new Date(), settings.timezone) from
 * src/lib/dateKey.ts for timezone correctness) rather than reading the
 * system clock itself, so it can be exercised with fixed test dates without
 * ever touching the real clock.
 *
 * Precedence: explicit manual theme > seasonal mode off > festival window
 * (gated by festivalDecorationsEnabled + festivalRegion) > season month band.
 * Season bands are Northern-hemisphere / India-centric (Dec-Feb winter ...
 * Oct-Nov autumn) — a deliberate v1 scoping choice, not an oversight.
 */
export function resolveSeasonalTheme(input: {
  dateKey: string;
  settings: SeasonalSettingsSlice;
}): { themeId: SeasonalThemeId; isFestivalWindow: boolean } {
  const { dateKey, settings } = input;

  const manual = settings.manualSeasonalTheme;
  if (manual && manual !== "auto" && MANUAL_THEME_SET.has(manual)) {
    return { themeId: manual as SeasonalThemeId, isFestivalWindow: false };
  }

  if (!settings.seasonalModeEnabled) {
    return { themeId: "default", isFestivalWindow: false };
  }

  const [yearStr, monthStr, dayStr] = dateKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr); // 1-12
  const day = Number(dayStr);

  if (settings.festivalDecorationsEnabled) {
    if ((month === 12 && day === 31) || (month === 1 && day <= 2)) {
      return { themeId: "new_year", isFestivalWindow: true };
    }
    if (month === 12 && day >= 18 && day <= 27) {
      return { themeId: "christmas", isFestivalWindow: true };
    }
    if (settings.festivalRegion !== "global") {
      const forYear = FESTIVAL_DATES[year];
      if (forYear?.diwali && Math.abs(daysBetween(dateKey, forYear.diwali)) <= 2) {
        return { themeId: "diwali", isFestivalWindow: true };
      }
      if (forYear?.pongal && Math.abs(daysBetween(dateKey, forYear.pongal)) <= 1) {
        return { themeId: "pongal", isFestivalWindow: true };
      }
    }
  }

  if (month === 12 || month === 1 || month === 2) return { themeId: "winter", isFestivalWindow: false };
  if (month === 3 || month === 4) return { themeId: "spring", isFestivalWindow: false };
  if (month === 5 || month === 6) return { themeId: "summer", isFestivalWindow: false };
  if (month >= 7 && month <= 9) return { themeId: "monsoon", isFestivalWindow: false };
  return { themeId: "autumn", isFestivalWindow: false }; // 10-11
}
