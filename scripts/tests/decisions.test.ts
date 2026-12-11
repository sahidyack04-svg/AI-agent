// Integration tests for the Personal Decision Assistant against the real
// database, using clearly-marked isolated test rows cleaned up within each
// test — never touches real user data.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { createDecision, updateDecision, getDecisions, getDecisionDetails } from "@/lib/decisions";
import { inferLinks, getRelevantConnections } from "@/lib/intelligenceGraph";
import { createAiraTools } from "@/lib/aiTools";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_DECISION__";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callTool<T>(tool: any, input: unknown): Promise<T> {
  return (await tool.execute(input, { toolCallId: "test", messages: [] })) as T;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("createDecision + getDecisionDetails: stores real options and recommendation, starts 'open'", async () => {
    const userId = testUserId();
    const decision = await createDecision(userId, { question: `${MARKER} Option A or B?`, options: ["A", "B"], recommendation: "Lean toward A given your stated priorities." });
    try {
      assert.equal(decision.status, "open");
      const details = await getDecisionDetails(userId, decision.id);
      assert.deepEqual(details?.options, ["A", "B"]);
      assert.equal(details?.finalChoice, null);
    } finally {
      await prisma.decision.delete({ where: { id: decision.id } });
    }
  });

  t.test("updateDecision: setting finalChoice automatically moves status to 'decided', never left dangling as 'open'", async () => {
    const userId = testUserId();
    const decision = await createDecision(userId, { question: `${MARKER} Which project first?`, options: ["X", "Y"] });
    try {
      const result = await updateDecision(userId, decision.id, { finalChoice: "X" });
      assert.ok(result.ok);
      if (result.ok) assert.equal(result.decision.status, "decided");

      const row = await prisma.decision.findUnique({ where: { id: decision.id } });
      assert.equal(row?.finalChoice, "X");
    } finally {
      await prisma.decision.delete({ where: { id: decision.id } });
    }
  });

  t.test("updateDecision: rejects a decision belonging to another user", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const foreign = await createDecision(otherUserId, { question: `${MARKER} Foreign decision`, options: ["A"] });
    try {
      const result = await updateDecision(userId, foreign.id, { finalChoice: "A" });
      assert.equal(result.ok, false);
      const row = await prisma.decision.findUnique({ where: { id: foreign.id } });
      assert.equal(row?.finalChoice, null, "the forbidden update must have had zero effect");
    } finally {
      await prisma.decision.delete({ where: { id: foreign.id } });
    }
  });

  t.test("getDecisions: filters by status correctly", async () => {
    const userId = testUserId();
    const open = await createDecision(userId, { question: `${MARKER} Open one`, options: ["A"] });
    const decided = await createDecision(userId, { question: `${MARKER} Decided one`, options: ["A"] });
    await updateDecision(userId, decided.id, { finalChoice: "A" });
    try {
      const openOnes = await getDecisions(userId, "open");
      const decidedOnes = await getDecisions(userId, "decided");
      assert.ok(openOnes.some((d) => d.id === open.id));
      assert.ok(!openOnes.some((d) => d.id === decided.id));
      assert.ok(decidedOnes.some((d) => d.id === decided.id));
    } finally {
      await prisma.decision.deleteMany({ where: { id: { in: [open.id, decided.id] } } });
    }
  });

  t.test("inferLinks: connects a decision to a goal/project it genuinely mentions", async () => {
    const userId = testUserId();
    const goalName = `${MARKER}SwitchCareers`;
    const goal = await prisma.goal.create({ data: { userId, title: goalName, category: "personal" } });
    const decision = await createDecision(userId, { question: `${MARKER} Should this affect ${goalName}?`, options: ["Yes", "No"] });
    try {
      await inferLinks(userId);
      const connections = await getRelevantConnections(userId, "decision", decision.id);
      assert.ok(connections.some((c) => c.source.type === "goal" || c.target.type === "goal"), "decision must link to the goal it genuinely mentions");
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId, OR: [{ sourceId: decision.id, sourceType: "decision" }, { targetId: decision.id, targetType: "decision" }] } });
      await prisma.decision.delete({ where: { id: decision.id } });
      await prisma.goal.delete({ where: { id: goal.id } });
    }
  });

  t.test("AI tool isolation: a user's decision tools can never read or update another user's decision", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const foreign = await createDecision(otherUserId, { question: `${MARKER} Foreign AI tool test`, options: ["A"] });
    try {
      const tools = createAiraTools(userId);
      const details = await callTool<{ ok: boolean }>(tools.get_decision_details, { decisionId: foreign.id });
      assert.equal(details.ok, false);

      const update = await callTool<{ ok: boolean }>(tools.update_decision, { decisionId: foreign.id, finalChoice: "A" });
      assert.equal(update.ok, false);
    } finally {
      await prisma.decision.delete({ where: { id: foreign.id } });
    }
  });
}
