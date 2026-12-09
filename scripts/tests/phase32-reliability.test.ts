// Phase 3.2 reliability tests: duplicate tool-call execution guarding,
// honest model-failure error messages, and the diagram-grading numeric
// tolerance fix. Uses the real DB (via testUsers) for the dedupe test since
// it must prove an actual duplicate DB write was prevented, not just that a
// function was called twice.
import assert from "node:assert/strict";
import { createAiraTools } from "@/lib/aiTools";
import { describeModelError } from "@/lib/ollama";
import { gradeDiagramAnswer } from "@/lib/diagram";
import { prisma } from "@/lib/db";
import { testUserId } from "./testUsers";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("create_task: calling the SAME tool with IDENTICAL args twice in one createAiraTools() instance creates only one row", async () => {
    const userId = testUserId();
    const tools = createAiraTools(userId);
    const args = { title: "__DEDUPE_TEST_TASK__", category: "study" as const, priority: "medium" as const };
    const [first, second] = await Promise.all([
      (tools.create_task as unknown as { execute: (a: typeof args) => Promise<{ ok: boolean; taskId?: number }> }).execute(args),
      (tools.create_task as unknown as { execute: (a: typeof args) => Promise<{ ok: boolean; taskId?: number }> }).execute(args),
    ]);
    assert.equal(first.ok, true);
    assert.deepEqual(first, second); // same cached result, not two separate creates
    const rows = await prisma.dailyTask.findMany({ where: { userId, title: "__DEDUPE_TEST_TASK__" } });
    assert.equal(rows.length, 1);
    await prisma.dailyTask.deleteMany({ where: { userId, title: "__DEDUPE_TEST_TASK__" } });
  });

  t.test("create_task: DIFFERENT args are never deduped against each other", async () => {
    const userId = testUserId();
    const tools = createAiraTools(userId);
    type Args = { title: string; category: "study"; priority: "medium" };
    const execute = (tools.create_task as unknown as { execute: (a: Args) => Promise<{ ok: boolean }> }).execute;
    await execute({ title: "__DEDUPE_TEST_A__", category: "study", priority: "medium" });
    await execute({ title: "__DEDUPE_TEST_B__", category: "study", priority: "medium" });
    const rows = await prisma.dailyTask.findMany({ where: { userId, title: { in: ["__DEDUPE_TEST_A__", "__DEDUPE_TEST_B__"] } } });
    assert.equal(rows.length, 2);
    await prisma.dailyTask.deleteMany({ where: { userId, title: { in: ["__DEDUPE_TEST_A__", "__DEDUPE_TEST_B__"] } } });
  });

  t.test("create_task: a SECOND createAiraTools() call (a new request) is NOT deduped against the first", async () => {
    const userId = testUserId();
    const args = { title: "__DEDUPE_TEST_CROSS_REQUEST__", category: "study" as const, priority: "medium" as const };
    type Args = typeof args;
    const execute1 = (createAiraTools(userId).create_task as unknown as { execute: (a: Args) => Promise<{ ok: boolean }> }).execute;
    const execute2 = (createAiraTools(userId).create_task as unknown as { execute: (a: Args) => Promise<{ ok: boolean }> }).execute;
    await execute1(args);
    await execute2(args); // legitimate repeat in a LATER turn — must actually create a second task
    const rows = await prisma.dailyTask.findMany({ where: { userId, title: "__DEDUPE_TEST_CROSS_REQUEST__" } });
    assert.equal(rows.length, 2);
    await prisma.dailyTask.deleteMany({ where: { userId, title: "__DEDUPE_TEST_CROSS_REQUEST__" } });
  });

  t.test("describeModelError: classifies a quota/429 error honestly without exposing stack internals", () => {
    const msg = describeModelError(new Error("RetryError: You exceeded your current quota, please check your plan. RESOURCE_EXHAUSTED 429"));
    assert.match(msg.toLowerCase(), /usage limit|rate limit/);
    assert.doesNotMatch(msg, /RetryError|RESOURCE_EXHAUSTED/);
  });

  t.test("describeModelError: classifies a network failure", () => {
    const msg = describeModelError(new Error("fetch failed: ECONNREFUSED"));
    assert.match(msg.toLowerCase(), /network|reach|localhost/);
  });

  t.test("describeModelError: falls back to an honest generic message for an unrecognized error", () => {
    const msg = describeModelError(new Error("some totally novel failure mode"));
    assert.equal(typeof msg, "string");
    assert.ok(msg.length > 0);
    assert.doesNotMatch(msg, /some totally novel failure mode/);
  });

  t.test("gradeDiagramAnswer: numeric answers tolerate unit suffixes and trailing zeros", () => {
    assert.equal(gradeDiagramAnswer("13", "13 cm"), true);
    assert.equal(gradeDiagramAnswer("13", "13.0"), true);
    assert.equal(gradeDiagramAnswer("14.14", "14.1"), true); // within 1% tolerance
  });

  t.test("gradeDiagramAnswer: numeric answers still reject a genuinely wrong value", () => {
    assert.equal(gradeDiagramAnswer("13", "14"), false);
  });

  t.test("gradeDiagramAnswer: word/label answers remain exact (case/whitespace-insensitive only)", () => {
    assert.equal(gradeDiagramAnswer("nucleus", " Nucleus "), true);
    assert.equal(gradeDiagramAnswer("nucleus", "mitochondria"), false);
  });
}
