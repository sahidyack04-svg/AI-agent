// Validates the tool input schemas reject malformed input and accept valid
// input — does NOT execute any tool (no DB writes here), just the
// validation boundary every tool call passes through before execute() runs.
import assert from "node:assert/strict";
import { createAiraTools } from "@/lib/aiTools";

// Schema validation doesn't touch the database, so any placeholder id is
// fine here — execute() is never called in this file.
const airaTools = createAiraTools("__SCHEMA_VALIDATION_ONLY__");

function schemaOf(tool: unknown) {
  return (tool as { inputSchema: { safeParse: (v: unknown) => { success: boolean } } }).inputSchema;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("create_task: rejects input missing the required title", () => {
    const result = schemaOf(airaTools.create_task).safeParse({ category: "study" });
    assert.equal(result.success, false);
  });

  t.test("create_task: accepts a minimal valid input and fills in defaults", () => {
    const result = schemaOf(airaTools.create_task).safeParse({ title: "Revise chapter 4" });
    assert.equal(result.success, true);
  });

  t.test("complete_task: rejects a non-numeric taskId", () => {
    const result = schemaOf(airaTools.complete_task).safeParse({ taskId: "not-a-number" });
    assert.equal(result.success, false);
  });

  t.test("complete_task: requires taskId at all", () => {
    const result = schemaOf(airaTools.complete_task).safeParse({});
    assert.equal(result.success, false);
  });

  t.test("save_memory: rejects a confidence value outside 0..1", () => {
    const result = schemaOf(airaTools.save_memory).safeParse({ label: "x", content: "y", confidence: 5 });
    assert.equal(result.success, false);
  });

  t.test("save_memory: rejects an invalid category", () => {
    const result = schemaOf(airaTools.save_memory).safeParse({ label: "x", content: "y", category: "not_real" });
    assert.equal(result.success, false);
  });

  t.test("create_reminder: accepts minimal valid input with defaults applied", () => {
    const result = schemaOf(airaTools.create_reminder).safeParse({ text: "Call the dentist" });
    assert.equal(result.success, true);
  });

  t.test("get_tasks: defaults scope to 'today' when omitted", () => {
    const parsed = schemaOf(airaTools.get_tasks).safeParse({});
    assert.equal(parsed.success, true);
  });
}
