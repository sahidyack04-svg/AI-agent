// Phase 9 — proves realtimeVoiceEnabled is opt-in, never silently on, for
// any account — matching the same "default false" pattern already proven
// for leaderboardOptIn (see leaderboard.test.ts).
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { testUserId, secondTestUserId } from "./testUsers";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("realtimeVoiceEnabled defaults to false for a fresh account", async () => {
    const userId = secondTestUserId();
    const settings = await prisma.settings.upsert({ where: { userId }, update: {}, create: { userId } });
    assert.equal(settings.realtimeVoiceEnabled, false, "real-time Voice Mode must never be on by default");
  });

  t.test("turning realtimeVoiceEnabled on does not change any other account's setting", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    await prisma.settings.upsert({ where: { userId: userA }, update: { realtimeVoiceEnabled: true }, create: { userId: userA, realtimeVoiceEnabled: true } });
    try {
      const settingsB = await prisma.settings.upsert({ where: { userId: userB }, update: {}, create: { userId: userB } });
      assert.equal(settingsB.realtimeVoiceEnabled, false, "enabling it for user A must never affect user B");
    } finally {
      await prisma.settings.update({ where: { userId: userA }, data: { realtimeVoiceEnabled: false } });
    }
  });
}
