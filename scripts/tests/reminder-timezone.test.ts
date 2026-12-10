// Regression test for a real bug found while wiring the 7 PM IST daily
// digest: zonedWallTimeToUtc compared each iteration's local reading against
// the EVOLVING guess instead of the fixed original target, so a 2-iteration
// fixed-count loop always overshot by one full UTC-offset width once
// converged. Every zoned reminder time (discoverySummaryTime,
// eveningCheckInTime) was silently off by exactly the zone's offset.
import assert from "node:assert/strict";
import { zonedWallTimeToUtc, nextTimeToday } from "@/app/api/settings/route";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("zonedWallTimeToUtc: 19:00 Asia/Kolkata (UTC+5:30, no DST) resolves to 13:30 UTC, not 08:00", () => {
    const result = zonedWallTimeToUtc(2026, 12, 10, 19, 0, "Asia/Kolkata");
    assert.equal(result.toISOString(), "2026-12-10T13:30:00.000Z");
  });

  t.test("zonedWallTimeToUtc: 09:00 America/New_York in DST (EDT, UTC-4) resolves correctly", () => {
    const result = zonedWallTimeToUtc(2026, 7, 4, 9, 0, "America/New_York");
    assert.equal(result.toISOString(), "2026-07-04T13:00:00.000Z");
  });

  t.test("zonedWallTimeToUtc: 09:00 America/New_York outside DST (EST, UTC-5) resolves correctly", () => {
    const result = zonedWallTimeToUtc(2026, 1, 4, 9, 0, "America/New_York");
    assert.equal(result.toISOString(), "2026-01-04T14:00:00.000Z");
  });

  t.test("nextTimeToday: round-trips back to the same local wall-clock reading in the target timezone", () => {
    const due = nextTimeToday("19:00", "Asia/Kolkata");
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(due);
    const get = (type: string) => parts.find((p) => p.type === type)?.value;
    assert.equal(`${get("hour")}:${get("minute")}`, "19:00");
  });
}
