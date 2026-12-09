import assert from "node:assert/strict";
import { selectRelevantMemories, type RelevanceMemory } from "@/lib/memoryRelevance";

function mem(id: number, label: string, content: string, daysAgo = 0): RelevanceMemory {
  return { id, label, content, updatedAt: new Date(Date.now() - daysAgo * 86_400_000) };
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("selectRelevantMemories: below threshold, returns everything unfiltered", () => {
    const memories = [mem(1, "School", "Studies at XYZ"), mem(2, "Diet", "Vegetarian")];
    const result = selectRelevantMemories("what's the weather", memories);
    assert.equal(result.length, 2);
  });

  t.test("selectRelevantMemories: above threshold, keyword match wins over unrelated ones", () => {
    const memories = Array.from({ length: 10 }, (_, i) => mem(i, `Memory ${i}`, `filler content ${i}`));
    memories.push(mem(99, "Chemistry exam", "Exam on Friday covering chapters 4-6"));
    const result = selectRelevantMemories("help me study for my chemistry exam", memories);
    assert.ok(result.some((m) => m.id === 99), "the keyword-matching memory must be included");
  });

  t.test("selectRelevantMemories: no keyword match falls back to most recently updated, never empty", () => {
    const memories = Array.from({ length: 10 }, (_, i) => mem(i, `Topic ${i}`, `unrelated fact ${i}`, i));
    const result = selectRelevantMemories("completely unrelated gibberish zzzqqq", memories);
    assert.ok(result.length > 0, "must never silently return nothing when memories exist");
    assert.equal(result[0].id, 0, "most recently updated (daysAgo=0) must come first in the fallback");
  });

  t.test("selectRelevantMemories: respects the limit parameter", () => {
    const memories = Array.from({ length: 20 }, (_, i) => mem(i, `Study tip ${i}`, "study content"));
    const result = selectRelevantMemories("give me a study tip", memories, 3);
    assert.ok(result.length <= 3);
  });

  t.test("selectRelevantMemories: an 'instruction' memory is never dropped, even with zero keyword overlap", () => {
    const memories = Array.from({ length: 20 }, (_, i) => mem(i, `Study tip ${i}`, "study content"));
    memories.push({ ...mem(99, "Always reply in Tamil", "The user asked AIRA to always respond in Tamil"), category: "instruction" });
    const result = selectRelevantMemories("what's 2 plus 2", memories);
    assert.ok(result.some((m) => m.id === 99), "an instruction-category memory must always be included regardless of keyword match");
  });

  t.test("selectRelevantMemories: pinned is a ranking boost, not a hard gate — unpinned can still surface", () => {
    const memories = Array.from({ length: 10 }, (_, i) => mem(i, `Memory ${i}`, `filler content ${i}`));
    memories.push({ ...mem(99, "Chemistry exam", "Exam on Friday covering chapters 4-6"), pinned: false });
    const result = selectRelevantMemories("help me study for my chemistry exam", memories);
    assert.ok(result.some((m) => m.id === 99), "an unpinned but relevant memory must still be surfaced, not hidden just because it's unpinned");
  });
}
