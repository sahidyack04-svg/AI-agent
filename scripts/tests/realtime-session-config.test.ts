// Phase 9 — proves the realtime (Gemini Live) session config is built
// correctly and safely: every one of the 29 AIRA tools gets a matching
// function declaration, the model is always locked server-side, and the
// system instruction actually reuses buildSystemPrompt's personalisation.
import assert from "node:assert/strict";
import { createAiraTools } from "@/lib/aiTools";
import {
  GEMINI_LIVE_MODEL,
  buildRealtimeToolDeclarations,
  buildRealtimeSessionConfig,
  buildRealtimeSystemInstruction,
} from "@/lib/realtimeSession";
import { GEMINI_PRIMARY_MODEL } from "@/lib/modelRouter";
import { prisma } from "@/lib/db";
import { testUserId } from "./testUsers";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("buildRealtimeToolDeclarations: one declaration per real AIRA tool, with real parameters", () => {
    const toolNames = Object.keys(createAiraTools("__SCHEMA_VALIDATION_ONLY__"));
    const declarations = buildRealtimeToolDeclarations("__SCHEMA_VALIDATION_ONLY__");

    assert.equal(declarations.length, toolNames.length, "every tool must get exactly one declaration, no more, no fewer");
    for (const name of toolNames) {
      const decl = declarations.find((d) => d.name === name);
      assert.ok(decl, `missing declaration for ${name}`);
      assert.ok(decl!.description.length > 0, `${name} must have a non-empty description`);
      assert.ok(decl!.parameters && typeof decl!.parameters === "object", `${name} must have a parameters object`);
    }
  });

  t.test("buildRealtimeToolDeclarations: create_task requires title, complete_task requires taskId", () => {
    const declarations = buildRealtimeToolDeclarations("__SCHEMA_VALIDATION_ONLY__");
    const createTask = declarations.find((d) => d.name === "create_task");
    const completeTask = declarations.find((d) => d.name === "complete_task");
    assert.ok((createTask!.parameters.required as string[]).includes("title"));
    assert.ok((completeTask!.parameters.required as string[]).includes("taskId"));
  });

  t.test("buildRealtimeToolDeclarations: parameters never carry the AI-SDK-only $schema key", () => {
    const declarations = buildRealtimeToolDeclarations("__SCHEMA_VALIDATION_ONLY__");
    for (const decl of declarations) {
      assert.ok(!("$schema" in decl.parameters), `${decl.name} must not leak the $schema key into Gemini's function declaration`);
    }
  });

  t.test("the realtime model is a distinct constant from the text-chat model", () => {
    assert.notEqual(GEMINI_LIVE_MODEL, GEMINI_PRIMARY_MODEL, "Phase 9 must not silently reuse/replace the text-chat model constant");
  });

  t.test("buildRealtimeSessionConfig: always locks the model server-side regardless of extraneous input", () => {
    const config = buildRealtimeSessionConfig([], "system text");
    assert.equal(config.model, GEMINI_LIVE_MODEL);
    // @ts-expect-error -- deliberately probing that there is no parameter to override the model
    const attempted = buildRealtimeSessionConfig([], "system text", "gemini-super-pro-max");
    assert.equal(attempted.model, GEMINI_LIVE_MODEL, "a third argument must never change the locked model");
  });

  t.test("buildRealtimeSystemInstruction: contains the real user's saved name", async () => {
    const userId = testUserId();
    await prisma.settings.upsert({ where: { userId }, update: { userName: "__TEST_VOICE_NAME__" }, create: { userId, userName: "__TEST_VOICE_NAME__" } });
    try {
      const instruction = await buildRealtimeSystemInstruction(userId);
      assert.ok(instruction.includes("__TEST_VOICE_NAME__"), "system instruction must include the user's real saved name");
      assert.ok(instruction.toLowerCase().includes("interrupt"), "system instruction must mention interruption/barge-in behaviour");
    } finally {
      await prisma.settings.update({ where: { userId }, data: { userName: null } });
    }
  });
}
