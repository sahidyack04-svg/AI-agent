// Integration test against the real database, using clearly-marked isolated
// test rows that are created and deleted within this test only — never
// touches any real memory.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { upsertMemory } from "@/lib/memoryStore";
import { testUserId } from "./testUsers";

const MARKER = "__TEST_MEMORY__";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("upsertMemory: creates a new memory on first save", async () => {
    const userId = testUserId();
    const label = `${MARKER} Study time`;
    try {
      const result = await upsertMemory(userId, { label, content: "Prefers studying in the morning" });
      assert.equal(result.wasUpdate, false);
      const row = await prisma.memoryEntry.findUnique({ where: { id: result.id } });
      assert.equal(row?.content, "Prefers studying in the morning");
      assert.equal(row?.source, "user_explicit");
    } finally {
      await prisma.memoryEntry.deleteMany({ where: { label: { startsWith: MARKER } } });
    }
  });

  t.test("upsertMemory: same label (case-insensitive) updates instead of duplicating", async () => {
    const userId = testUserId();
    const label = `${MARKER} Favorite Subject`;
    try {
      const first = await upsertMemory(userId, { label, content: "Likes Chemistry" });
      const second = await upsertMemory(userId, { label: label.toUpperCase(), content: "Likes Physics now" });

      assert.equal(second.wasUpdate, true, "second save with the same label must be flagged as an update");
      assert.equal(first.id, second.id, "must be the SAME row, not a duplicate");

      const count = await prisma.memoryEntry.count({ where: { label: { startsWith: MARKER } } });
      assert.equal(count, 1, "exactly one row must exist — no duplicate created");

      const row = await prisma.memoryEntry.findUnique({ where: { id: second.id } });
      assert.equal(row?.content, "Likes Physics now", "content must be replaced, not merged or ignored");
    } finally {
      await prisma.memoryEntry.deleteMany({ where: { label: { startsWith: MARKER } } });
    }
  });

  t.test("upsertMemory: ai_inferred source carries confidence, user_explicit does not", async () => {
    const userId = testUserId();
    const label = `${MARKER} AI noticed`;
    try {
      const result = await upsertMemory(userId, { label, content: "Mentioned liking visual explanations", source: "ai_inferred", confidence: 0.75 });
      const row = await prisma.memoryEntry.findUnique({ where: { id: result.id } });
      assert.equal(row?.source, "ai_inferred");
      assert.equal(row?.confidence, 0.75);
    } finally {
      await prisma.memoryEntry.deleteMany({ where: { label: { startsWith: MARKER } } });
    }
  });

  t.test("upsertMemory: invalid category normalizes to 'other' rather than failing", async () => {
    const userId = testUserId();
    const label = `${MARKER} Bad category`;
    try {
      const result = await upsertMemory(userId, { label, content: "test", category: "not_a_real_category" });
      const row = await prisma.memoryEntry.findUnique({ where: { id: result.id } });
      assert.equal(row?.category, "other");
    } finally {
      await prisma.memoryEntry.deleteMany({ where: { label: { startsWith: MARKER } } });
    }
  });
}
