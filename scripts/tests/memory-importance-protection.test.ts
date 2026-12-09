// Phase 5 — proves a model-inferred memory write can never silently clobber
// something the user explicitly told AIRA to remember, using real DB rows.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { upsertMemory } from "@/lib/memoryStore";
import { testUserId } from "./testUsers";

const MARKER = "__TEST_MEMORY_PROTECTION__";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("upsertMemory: ai_inferred write never overwrites an existing user_explicit entry with the same label", async () => {
    const userId = testUserId();
    const label = `${MARKER} Preferred study time`;
    try {
      const original = await upsertMemory(userId, { label, content: "Mornings, before 9am", source: "user_explicit" });
      const attempt = await upsertMemory(userId, { label, content: "Evenings, the model guessed wrong", source: "ai_inferred" });

      assert.equal(attempt.wasUpdate, false, "the AI-inferred write must report it did not update anything");
      assert.equal(attempt.protected, true, "the AI-inferred write must be flagged as protected");
      assert.equal(attempt.id, original.id);

      const row = await prisma.memoryEntry.findUnique({ where: { id: original.id } });
      assert.equal(row?.content, "Mornings, before 9am", "the user's explicit content must be untouched");
      assert.equal(row?.source, "user_explicit", "source must remain user_explicit");
    } finally {
      await prisma.memoryEntry.deleteMany({ where: { label: { startsWith: MARKER } } });
    }
  });

  t.test("upsertMemory: ai_inferred write CAN update an existing ai_inferred entry with the same label", async () => {
    const userId = testUserId();
    const label = `${MARKER} Favorite subject noticed`;
    try {
      const first = await upsertMemory(userId, { label, content: "Mentioned liking Chemistry", source: "ai_inferred", confidence: 0.6 });
      const second = await upsertMemory(userId, { label, content: "Mentioned liking Physics more now", source: "ai_inferred", confidence: 0.8 });

      assert.equal(second.wasUpdate, true, "an ai_inferred-to-ai_inferred update must proceed normally");
      assert.equal(second.protected, false);
      assert.equal(first.id, second.id);

      const row = await prisma.memoryEntry.findUnique({ where: { id: second.id } });
      assert.equal(row?.content, "Mentioned liking Physics more now");
    } finally {
      await prisma.memoryEntry.deleteMany({ where: { label: { startsWith: MARKER } } });
    }
  });

  t.test("upsertMemory: a user's own explicit edit can still overwrite their own explicit entry", async () => {
    const userId = testUserId();
    const label = `${MARKER} Diet`;
    try {
      const first = await upsertMemory(userId, { label, content: "Vegetarian", source: "user_explicit" });
      const second = await upsertMemory(userId, { label, content: "Vegan now", source: "user_explicit" });

      assert.equal(second.wasUpdate, true, "explicit user edits must never be blocked by the protection logic");
      assert.equal(second.protected, false);
      assert.equal(first.id, second.id);

      const row = await prisma.memoryEntry.findUnique({ where: { id: second.id } });
      assert.equal(row?.content, "Vegan now");
    } finally {
      await prisma.memoryEntry.deleteMany({ where: { label: { startsWith: MARKER } } });
    }
  });
}
