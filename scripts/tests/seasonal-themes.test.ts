// resolveSeasonalTheme is a pure function of an explicit date key, never
// the system clock — these exercise every festival/season window and the
// override hierarchy using fixed dates, per the "use test dates to verify
// future festivals without changing the actual system date" requirement.
import assert from "node:assert/strict";
import { resolveSeasonalTheme, daysUntilNext, type SeasonalSettingsSlice } from "@/lib/seasonalThemes";

const BASE: SeasonalSettingsSlice = {
  seasonalModeEnabled: true,
  festivalDecorationsEnabled: true,
  manualSeasonalTheme: null,
  festivalRegion: null,
};

function themeOn(dateKey: string, overrides: Partial<SeasonalSettingsSlice> = {}) {
  return resolveSeasonalTheme({ dateKey, settings: { ...BASE, ...overrides } }).themeId;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("resolveSeasonalTheme: Christmas window (Dec 18-27) resolves to christmas", () => {
    assert.equal(themeOn("2026-12-25"), "christmas");
    assert.equal(themeOn("2026-12-18"), "christmas");
    assert.equal(themeOn("2026-12-27"), "christmas");
  });

  t.test("resolveSeasonalTheme: Dec 17 and Dec 28 fall outside the Christmas window -> plain winter", () => {
    assert.equal(themeOn("2026-12-17"), "winter");
    assert.equal(themeOn("2026-12-28"), "winter");
  });

  t.test("resolveSeasonalTheme: after Christmas, December gradually returns to winter before New Year", () => {
    assert.equal(themeOn("2026-12-30"), "winter");
  });

  t.test("resolveSeasonalTheme: New Year window (Dec 31 - Jan 2)", () => {
    assert.equal(themeOn("2026-12-31"), "new_year");
    assert.equal(themeOn("2027-01-01"), "new_year");
    assert.equal(themeOn("2027-01-02"), "new_year");
    assert.equal(themeOn("2027-01-03"), "winter");
  });

  t.test("resolveSeasonalTheme: plain month bands for spring/summer/monsoon/autumn", () => {
    assert.equal(themeOn("2026-03-10"), "spring");
    assert.equal(themeOn("2026-05-20"), "summer");
    assert.equal(themeOn("2026-07-15"), "monsoon");
    assert.equal(themeOn("2026-10-25"), "autumn");
  });

  t.test("resolveSeasonalTheme: Diwali window is +-2 days around the looked-up table date, never hardcoded to a month number", () => {
    assert.equal(themeOn("2026-11-08"), "diwali"); // the table date itself
    assert.equal(themeOn("2026-11-06"), "diwali"); // -2 days, inclusive
    assert.equal(themeOn("2026-11-10"), "diwali"); // +2 days, inclusive
    assert.equal(themeOn("2026-11-05"), "autumn"); // -3 days, outside the window
    assert.equal(themeOn("2026-11-11"), "autumn"); // +3 days, outside the window
  });

  t.test("resolveSeasonalTheme: Pongal window is +-1 day around the looked-up table date", () => {
    assert.equal(themeOn("2026-01-14"), "pongal");
    assert.equal(themeOn("2026-01-13"), "pongal");
    assert.equal(themeOn("2026-01-12"), "winter"); // -2 days, outside the window
  });

  t.test("resolveSeasonalTheme: a manual theme always wins outright, regardless of date", () => {
    assert.equal(themeOn("2026-07-15", { manualSeasonalTheme: "pongal" }), "pongal");
    assert.equal(themeOn("2026-12-25", { manualSeasonalTheme: "default" }), "default");
  });

  t.test("resolveSeasonalTheme: manualSeasonalTheme 'auto' behaves identically to null", () => {
    assert.equal(themeOn("2026-12-25", { manualSeasonalTheme: "auto" }), "christmas");
  });

  t.test("resolveSeasonalTheme: seasonalModeEnabled false forces plain Lavender Nebula on any date", () => {
    assert.equal(themeOn("2026-12-25", { seasonalModeEnabled: false }), "default");
    assert.equal(themeOn("2026-11-08", { seasonalModeEnabled: false }), "default");
  });

  t.test("resolveSeasonalTheme: festivalDecorationsEnabled false suppresses a festival window but keeps the season band", () => {
    assert.equal(themeOn("2026-12-25", { festivalDecorationsEnabled: false }), "winter");
    assert.equal(themeOn("2026-11-08", { festivalDecorationsEnabled: false }), "autumn");
  });

  t.test("resolveSeasonalTheme: festivalRegion 'global' suppresses Diwali/Pongal but never Christmas/New Year", () => {
    assert.equal(themeOn("2026-11-08", { festivalRegion: "global" }), "autumn");
    assert.equal(themeOn("2026-01-14", { festivalRegion: "global" }), "winter");
    assert.equal(themeOn("2026-12-25", { festivalRegion: "global" }), "christmas");
    assert.equal(themeOn("2026-12-31", { festivalRegion: "global" }), "new_year");
  });

  t.test("resolveSeasonalTheme: Valentine's Day and Halloween are fixed-date, global (not region-gated)", () => {
    assert.equal(themeOn("2026-02-14"), "valentines");
    assert.equal(themeOn("2026-02-14", { festivalRegion: "global" }), "valentines");
    assert.equal(themeOn("2026-10-31"), "halloween");
    assert.equal(themeOn("2026-10-31", { festivalRegion: "global" }), "halloween");
  });

  t.test("resolveSeasonalTheme: Easter window is +-1 day around the looked-up table date, also not region-gated", () => {
    assert.equal(themeOn("2026-04-05"), "easter");
    assert.equal(themeOn("2026-04-04"), "easter");
    assert.equal(themeOn("2026-04-06"), "easter");
    assert.equal(themeOn("2026-04-05", { festivalRegion: "global" }), "easter");
    assert.equal(themeOn("2026-04-08"), "spring"); // outside the window
  });

  t.test("resolveSeasonalTheme: Holi window is +-1 day and is suppressed by festivalRegion 'global'", () => {
    assert.equal(themeOn("2026-03-03"), "holi");
    assert.equal(themeOn("2026-03-02"), "holi");
    assert.equal(themeOn("2026-03-05"), "spring"); // outside the window
    assert.equal(themeOn("2026-03-03", { festivalRegion: "global" }), "spring");
  });

  t.test("resolveSeasonalTheme: Onam window is +-1 day and is suppressed by festivalRegion 'global'", () => {
    assert.equal(themeOn("2026-08-26"), "onam");
    assert.equal(themeOn("2026-08-27"), "onam");
    assert.equal(themeOn("2026-08-29"), "monsoon"); // outside the window
    assert.equal(themeOn("2026-08-26", { festivalRegion: "global" }), "monsoon");
  });

  t.test("resolveSeasonalTheme: Navaratri is a real date RANGE, not a point +- days, and is region-gated", () => {
    assert.equal(themeOn("2026-10-11"), "navaratri"); // start
    assert.equal(themeOn("2026-10-15"), "navaratri"); // middle
    assert.equal(themeOn("2026-10-20"), "navaratri"); // end
    assert.equal(themeOn("2026-10-10"), "autumn"); // just before
    assert.equal(themeOn("2026-10-21"), "autumn"); // just after
    assert.equal(themeOn("2026-10-15", { festivalRegion: "global" }), "autumn");
  });

  t.test("resolveSeasonalTheme: Eid resolves from either the Fitr or Adha table date, and is region-gated", () => {
    assert.equal(themeOn("2026-03-20"), "eid"); // Eid al-Fitr
    assert.equal(themeOn("2026-05-27"), "eid"); // Eid al-Adha
    assert.equal(themeOn("2026-03-20", { festivalRegion: "global" }), "spring");
  });

  t.test("daysUntilNext: counts down within the same year, hits zero on the day itself, and rolls to next year once passed", () => {
    assert.equal(daysUntilNext({ month: 12, day: 25 }, "2026-12-20"), 5);
    assert.equal(daysUntilNext({ month: 12, day: 25 }, "2026-12-25"), 0);
    assert.equal(daysUntilNext({ month: 12, day: 25 }, "2026-12-26"), 364); // rolled to 2027-12-25, 2027 not a leap year
    assert.equal(daysUntilNext({ month: 1, day: 1 }, "2026-12-31"), 1);
    assert.equal(daysUntilNext({ month: 1, day: 1 }, "2026-01-01"), 0);
  });
}
