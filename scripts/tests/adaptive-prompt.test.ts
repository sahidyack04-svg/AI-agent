// Phase 5 — proves buildSystemPrompt actually composes preference-driven
// instructions, and always subordinates them to the user's explicit request
// for the current message.
import assert from "node:assert/strict";
import { buildSystemPrompt } from "@/lib/systemPrompt";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("buildSystemPrompt: with no prefs, the base prompt has no personalisation paragraph", () => {
    const prompt = buildSystemPrompt("Deeksha");
    assert.ok(!prompt.includes("Saved response preferences"), "no preferences block should appear when nothing is set");
  });

  t.test("buildSystemPrompt: explanationStyle=simple adds plain-language guidance", () => {
    const prompt = buildSystemPrompt("Deeksha", { explanationStyle: "simple" });
    assert.ok(prompt.includes("plain, simple language"), "the simple-style instruction must be present");
    assert.ok(!prompt.includes("full reasoning and working"), "the detailed-style instruction must NOT be present");
  });

  t.test("buildSystemPrompt: responseLength=short adds brevity guidance", () => {
    const prompt = buildSystemPrompt("Deeksha", { responseLength: "short" });
    assert.ok(prompt.includes("short, direct answers"), "the short-length instruction must be present");
  });

  t.test("buildSystemPrompt: preferredLanguage adds a language default, 'auto' adds nothing", () => {
    const withLang = buildSystemPrompt("Deeksha", { preferredLanguage: "Tamil" });
    assert.ok(withLang.includes("Tamil"), "the preferred language must be named in the prompt");

    const withAuto = buildSystemPrompt("Deeksha", { preferredLanguage: "auto" });
    assert.ok(!withAuto.includes("preferred language"), "'auto' must not add a fixed-language instruction");
  });

  t.test("buildSystemPrompt: learningPreference and currentPriorities are both surfaced verbatim", () => {
    const prompt = buildSystemPrompt("Deeksha", { learningPreference: "visual, examples first", currentPriorities: "board exams in March" });
    assert.ok(prompt.includes("visual, examples first"));
    assert.ok(prompt.includes("board exams in March"));
  });

  t.test("buildSystemPrompt: whenever any preference is set, the explicit-instruction-wins rule is always present", () => {
    const prompt = buildSystemPrompt("Deeksha", { explanationStyle: "detailed", responseLength: "long" });
    assert.ok(
      prompt.toLowerCase().includes("explicit instruction for this message always overrides"),
      "the subordination rule must always accompany any stored preference",
    );
  });

  t.test("buildSystemPrompt: an unrecognized preference value is ignored rather than injected raw", () => {
    const prompt = buildSystemPrompt("Deeksha", { explanationStyle: "condescending" as never });
    assert.ok(!prompt.includes("condescending"), "an invalid style value must never be echoed into the prompt");
  });
}
