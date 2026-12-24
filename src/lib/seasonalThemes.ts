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
  | "pongal"
  | "valentines"
  | "holi"
  | "eid"
  | "onam"
  | "navaratri"
  | "halloween"
  | "easter";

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
  "valentines",
  "holi",
  "eid",
  "onam",
  "navaratri",
  "halloween",
  "easter",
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

// Only a theme with a `moment` gets the full AIRA Moments treatment (logo
// decoration + interactive widget + greeting) — Christmas/Diwali/Pongal,
// plus New Year/Valentine's/Holi. Every other theme stays ambient-only.
export type MomentConfig = {
  /** {name} is replaced with the user's display name by the caller. */
  greeting: string;
  widget: "snow_globe" | "diya_lighting" | "pongal_pot" | "countdown_fireworks" | "heart_bloom" | "color_splash";
  logoDecoration: "wreath_lights" | "diya_glow" | "pot_steam" | "spark_burst" | "heart_bloom" | "color_dots";
  soundCue: "chime" | "spark" | "whoosh";
  /** Only Christmas/New Year count down to something; everyone else omits this. */
  countdownTo?: { month: number; day: number };
};

export type GroundShape = "snow_hills" | "warm_glow" | "meadow" | "rain_haze";

export type SeasonalThemeConfig = {
  label: string;
  particles?: { shape: ParticleShape; color: string; count: LayerCount; speed: "slow" | "medium" | "fast" };
  glow?: { color: string; pattern: GlowPattern; count: LayerCount };
  cornerMotif?: CornerMotif;
  /** CSS custom property carrying this theme's subtle overlay tint — also
   * used as the full-viewport sky-wash color (NebulaBackdrop) and the
   * card/sidebar surface tint (applySeasonalSurface), so one color drives
   * the whole app's look for this theme, not just a small decoration. */
  tintVar?: string;
  /** A full-width ground silhouette band (GroundScene), one of 4 shared
   * shapes — this plus the sky wash is what makes the theme read as an
   * actual scene instead of corner decoration. Omitted for restrained
   * themes where a literal ground doesn't fit. */
  ground?: GroundShape;
  moment?: MomentConfig;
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
    ground: "snow_hills",
  },
  christmas: {
    label: "Christmas",
    particles: { shape: "snow", color: "var(--season-icy-blue)", count: "medium", speed: "slow" },
    glow: { color: "var(--season-champagne-light)", pattern: "garland", count: "medium" },
    cornerMotif: "snow_branch",
    tintVar: "--season-champagne-light",
    ground: "snow_hills",
    moment: {
      greeting: "Merry Christmas, {name} — wishing you a warm, peaceful day.",
      widget: "snow_globe",
      logoDecoration: "wreath_lights",
      soundCue: "chime",
      countdownTo: { month: 12, day: 25 },
    },
  },
  new_year: {
    label: "New Year",
    glow: { color: "var(--season-champagne-light)", pattern: "scattered", count: "low" },
    tintVar: "--season-champagne-light",
    ground: "warm_glow",
    moment: {
      greeting: "Happy New Year, {name} — here's to a fresh start.",
      widget: "countdown_fireworks",
      logoDecoration: "spark_burst",
      soundCue: "spark",
      countdownTo: { month: 1, day: 1 },
    },
  },
  spring: {
    label: "Spring",
    particles: { shape: "petal", color: "var(--season-blossom-pink)", count: "low", speed: "medium" },
    cornerMotif: "blossom_branch",
    tintVar: "--season-blossom-pink",
    ground: "meadow",
  },
  summer: {
    label: "Summer",
    cornerMotif: "sun_leaf",
    tintVar: "--season-leaf-amber",
    ground: "warm_glow",
  },
  monsoon: {
    label: "Monsoon",
    particles: { shape: "rain", color: "var(--season-rain-blue)", count: "medium", speed: "fast" },
    tintVar: "--season-rain-blue",
    ground: "rain_haze",
  },
  autumn: {
    label: "Autumn",
    particles: { shape: "leaf", color: "var(--season-leaf-amber)", count: "low", speed: "medium" },
    cornerMotif: "sun_leaf",
    tintVar: "--season-leaf-amber",
    ground: "warm_glow",
  },
  diwali: {
    label: "Diwali",
    glow: { color: "var(--season-diya-amber)", pattern: "scattered", count: "medium" },
    cornerMotif: "kolam",
    tintVar: "--season-diya-amber",
    ground: "warm_glow",
    moment: {
      greeting: "Happy Diwali, {name} — may your day glow with light.",
      widget: "diya_lighting",
      logoDecoration: "diya_glow",
      soundCue: "spark",
    },
  },
  pongal: {
    label: "Pongal",
    glow: { color: "var(--season-kolam-gold)", pattern: "scattered", count: "low" },
    cornerMotif: "sugarcane",
    tintVar: "--season-kolam-gold",
    ground: "warm_glow",
    moment: {
      greeting: "Happy Pongal, {name} — here's to a joyful harvest season.",
      widget: "pongal_pot",
      logoDecoration: "pot_steam",
      soundCue: "whoosh",
    },
  },
  valentines: {
    label: "Valentine's Day",
    particles: { shape: "petal", color: "var(--season-rose-red)", count: "low", speed: "medium" },
    cornerMotif: "blossom_branch",
    tintVar: "--season-rose-red",
    ground: "meadow",
    moment: {
      greeting: "Happy Valentine's Day, {name} — sending warm thoughts your way.",
      widget: "heart_bloom",
      logoDecoration: "heart_bloom",
      soundCue: "chime",
    },
  },
  holi: {
    label: "Holi",
    particles: { shape: "petal", color: "var(--season-holi-magenta)", count: "medium", speed: "medium" },
    cornerMotif: "kolam",
    tintVar: "--season-holi-magenta",
    ground: "meadow",
    moment: {
      greeting: "Happy Holi, {name} — may your day be full of colour.",
      widget: "color_splash",
      logoDecoration: "color_dots",
      soundCue: "whoosh",
    },
  },
  eid: {
    label: "Eid",
    glow: { color: "var(--season-eid-emerald)", pattern: "scattered", count: "low" },
    tintVar: "--season-eid-emerald",
  },
  onam: {
    label: "Onam",
    particles: { shape: "petal", color: "var(--season-onam-gold)", count: "low", speed: "medium" },
    cornerMotif: "blossom_branch",
    tintVar: "--season-onam-gold",
    ground: "meadow",
  },
  navaratri: {
    label: "Navaratri",
    glow: { color: "var(--season-navaratri-crimson)", pattern: "scattered", count: "medium" },
    cornerMotif: "kolam",
    tintVar: "--season-navaratri-crimson",
    ground: "warm_glow",
  },
  halloween: {
    label: "Halloween",
    particles: { shape: "leaf", color: "var(--season-halloween-ember)", count: "low", speed: "medium" },
    cornerMotif: "sun_leaf",
    tintVar: "--season-halloween-ember",
    ground: "warm_glow",
  },
  easter: {
    label: "Easter",
    particles: { shape: "petal", color: "var(--season-easter-pastel)", count: "low", speed: "medium" },
    cornerMotif: "blossom_branch",
    ground: "meadow",
    tintVar: "--season-easter-pastel",
  },
};

/**
 * Real calendar dates for festivals whose date isn't a fixed month/day.
 * Diwali, Holi, Eid, Onam, and the Navaratri window follow lunar or
 * lunisolar calendars (dates genuinely move year to year); Pongal and
 * Easter are effectively fixed-ish but still looked up rather than
 * hardcoded into the date logic below, so every variable-date festival is
 * maintained the same way. These are sourced from public festival
 * calendars — verify against a current panchang/authoritative source
 * before relying on them, especially Eid (moon-sighting can shift the
 * actual observed date by a day from any precomputed table) and
 * Navaratri (a date RANGE, not a single point). Extend this table before
 * each new year; do not compute these astronomically.
 */
export const FESTIVAL_DATES: Record<
  number,
  {
    diwali?: string;
    pongal?: string;
    holi?: string;
    eidFitr?: string;
    eidAdha?: string;
    onam?: string;
    easter?: string;
    navaratriStart?: string;
    navaratriEnd?: string;
  }
> = {
  2025: {
    diwali: "2025-10-20",
    pongal: "2025-01-14",
    holi: "2025-03-14",
    eidFitr: "2025-03-31",
    eidAdha: "2025-06-07",
    onam: "2025-09-05",
    easter: "2025-04-20",
    navaratriStart: "2025-09-22",
    navaratriEnd: "2025-10-01",
  },
  2026: {
    diwali: "2026-11-08",
    pongal: "2026-01-14",
    holi: "2026-03-03",
    eidFitr: "2026-03-20",
    eidAdha: "2026-05-27",
    onam: "2026-08-26",
    easter: "2026-04-05",
    navaratriStart: "2026-10-11",
    navaratriEnd: "2026-10-20",
  },
  2027: {
    diwali: "2027-10-29",
    pongal: "2027-01-14",
    holi: "2027-03-22",
    eidFitr: "2027-03-09",
    eidAdha: "2027-05-16",
    onam: "2027-09-14",
    easter: "2027-03-28",
    navaratriStart: "2027-09-30",
    navaratriEnd: "2027-10-09",
  },
  2028: {
    diwali: "2028-10-17",
    pongal: "2028-01-14",
    holi: "2028-03-11",
    eidFitr: "2028-02-26",
    eidAdha: "2028-05-05",
    onam: "2028-09-02",
    easter: "2028-04-16",
    navaratriStart: "2028-09-19",
    navaratriEnd: "2028-09-28",
  },
  2029: {
    diwali: "2029-11-05",
    pongal: "2029-01-14",
    holi: "2029-03-01",
    eidFitr: "2029-02-14",
    eidAdha: "2029-04-24",
    onam: "2029-08-23",
    easter: "2029-04-01",
    navaratriStart: "2029-10-08",
    navaratriEnd: "2029-10-17",
  },
};

function daysBetween(aKey: string, bKey: string): number {
  const a = parseDateKey(aKey).getTime();
  const b = parseDateKey(bKey).getTime();
  return Math.round((b - a) / 86_400_000);
}

/**
 * Days from `dateKey` to the next occurrence of `target` (month/day), this
 * year if it hasn't happened yet, otherwise next year. Returns 0 on the day
 * itself. Pure — takes dateKey explicitly, same testability reasoning as
 * resolveSeasonalTheme.
 */
export function daysUntilNext(target: { month: number; day: number }, dateKey: string): number {
  const [yearStr] = dateKey.split("-");
  const year = Number(yearStr);
  const pad = (n: number) => String(n).padStart(2, "0");
  const thisYearKey = `${year}-${pad(target.month)}-${pad(target.day)}`;
  const diff = daysBetween(dateKey, thisYearKey);
  if (diff >= 0) return diff;
  const nextYearKey = `${year + 1}-${pad(target.month)}-${pad(target.day)}`;
  return daysBetween(dateKey, nextYearKey);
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
    // Fixed-date, global observances — not gated by festivalRegion, same
    // tier as Christmas/New Year above.
    if ((month === 12 && day === 31) || (month === 1 && day <= 2)) {
      return { themeId: "new_year", isFestivalWindow: true };
    }
    if (month === 12 && day >= 18 && day <= 27) {
      return { themeId: "christmas", isFestivalWindow: true };
    }
    if (month === 2 && day === 14) {
      return { themeId: "valentines", isFestivalWindow: true };
    }
    if (month === 10 && day === 31) {
      return { themeId: "halloween", isFestivalWindow: true };
    }
    const forYear = FESTIVAL_DATES[year];
    if (forYear?.easter && Math.abs(daysBetween(dateKey, forYear.easter)) <= 1) {
      return { themeId: "easter", isFestivalWindow: true };
    }

    // India/South-Asia-specific observances — suppressed when festivalRegion
    // is "global", same as Diwali/Pongal already were.
    if (settings.festivalRegion !== "global") {
      if (forYear?.diwali && Math.abs(daysBetween(dateKey, forYear.diwali)) <= 2) {
        return { themeId: "diwali", isFestivalWindow: true };
      }
      if (forYear?.pongal && Math.abs(daysBetween(dateKey, forYear.pongal)) <= 1) {
        return { themeId: "pongal", isFestivalWindow: true };
      }
      if (forYear?.holi && Math.abs(daysBetween(dateKey, forYear.holi)) <= 1) {
        return { themeId: "holi", isFestivalWindow: true };
      }
      if (forYear?.onam && Math.abs(daysBetween(dateKey, forYear.onam)) <= 1) {
        return { themeId: "onam", isFestivalWindow: true };
      }
      if (
        forYear?.navaratriStart &&
        forYear?.navaratriEnd &&
        daysBetween(forYear.navaratriStart, dateKey) >= 0 &&
        daysBetween(dateKey, forYear.navaratriEnd) >= 0
      ) {
        return { themeId: "navaratri", isFestivalWindow: true };
      }
      if (
        (forYear?.eidFitr && Math.abs(daysBetween(dateKey, forYear.eidFitr)) <= 1) ||
        (forYear?.eidAdha && Math.abs(daysBetween(dateKey, forYear.eidAdha)) <= 1)
      ) {
        return { themeId: "eid", isFestivalWindow: true };
      }
    }
  }

  if (month === 12 || month === 1 || month === 2) return { themeId: "winter", isFestivalWindow: false };
  if (month === 3 || month === 4) return { themeId: "spring", isFestivalWindow: false };
  if (month === 5 || month === 6) return { themeId: "summer", isFestivalWindow: false };
  if (month >= 7 && month <= 9) return { themeId: "monsoon", isFestivalWindow: false };
  return { themeId: "autumn", isFestivalWindow: false }; // 10-11
}
