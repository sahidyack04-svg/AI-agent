// Proves the 10 new academic AI tools enforce the same per-user ownership
// as every other tool — a tool scoped to user A must never read user B's
// academic records, even when given B's real subject/goal id.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { createAiraTools } from "@/lib/aiTools";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_ACADEMIC_TOOLS__";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callTool<T>(tool: any, input: unknown): Promise<T> {
  return (await tool.execute(input, { toolCallId: "test", messages: [] })) as T;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("get_academic_profile / get_subject_progress: user A never sees user B's subjects", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    const subjectB = await prisma.subject.create({ data: { userId: userB, name: `${MARKER} B subject ${Date.now()}`, confirmed: true } });
    const toolsForA = createAiraTools(userA);

    try {
      const profile = await callTool<{ subjects: { id: number }[] }>(toolsForA.get_academic_profile, {});
      assert.ok(!profile.subjects.some((s) => s.id === subjectB.id), "get_academic_profile for A must never list B's subject");

      const progress = await callTool<{ subjects: { id: number }[] }>(toolsForA.get_subject_progress, {});
      assert.ok(!progress.subjects.some((s) => s.id === subjectB.id), "get_subject_progress for A must never list B's subject");

      // Even when A explicitly asks for B's real subjectId.
      const scopedProgress = await callTool<{ subjects: unknown[] }>(toolsForA.get_subject_progress, { subjectId: subjectB.id });
      assert.equal(scopedProgress.subjects.length, 0, "requesting B's real subjectId as A must return nothing, not B's data");
    } finally {
      await prisma.subject.deleteMany({ where: { id: subjectB.id } });
    }
  });

  t.test("generate_practice_questions: user A cannot generate against user B's real subjectId", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    const subjectB = await prisma.subject.create({ data: { userId: userB, name: `${MARKER} B subject 2 ${Date.now()}`, confirmed: true } });
    const toolsForA = createAiraTools(userA);

    try {
      const result = await callTool<{ ok: boolean; error?: string }>(toolsForA.generate_practice_questions, { subjectId: subjectB.id });
      assert.equal(result.ok, false, "generating practice questions against another user's subjectId must fail, never silently succeed");
    } finally {
      await prisma.subject.deleteMany({ where: { id: subjectB.id } });
    }
  });

  t.test("create_revision_plan: a forged goalId belonging to user B is silently ignored, never attaches A's plan to B's goal", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    const goalB = await prisma.goal.create({ data: { userId: userB, title: `${MARKER} B goal ${Date.now()}` } });
    const toolsForA = createAiraTools(userA);

    try {
      const result = await callTool<{ ok: boolean; itemsCreated: number }>(toolsForA.create_revision_plan, { rangeDays: 1, goalId: goalB.id });
      assert.equal(result.ok, true, "the call itself should still succeed (the invalid goalId is just ignored, not a hard error)");

      const itemsLinkedToB = await prisma.studyPlanItem.findMany({ where: { userId: userA, goalId: goalB.id } });
      assert.equal(itemsLinkedToB.length, 0, "no StudyPlanItem created for A should ever end up linked to B's goal");

      await prisma.studyPlanItem.deleteMany({ where: { userId: userA } });
    } finally {
      await prisma.goal.deleteMany({ where: { id: goalB.id } });
    }
  });

  t.test("get_mistakes / get_weak_topics / get_topic_mastery: never cross user A/B boundary", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    const subjectB = await prisma.subject.create({ data: { userId: userB, name: `${MARKER} B mistakes subject ${Date.now()}`, confirmed: true } });
    const assessmentB = await prisma.assessment.create({ data: { userId: userB, subjectId: subjectB.id, kind: "practice", status: "in_progress" } });
    const questionB = await prisma.assessmentQuestion.create({
      data: { userId: userB, assessmentId: assessmentB.id, type: "mcq", prompt: `${MARKER} B q`, correctAnswer: "B", maxScore: 1, order: 0 },
    });
    const mistakeB = await prisma.mistake.create({
      data: { userId: userB, questionId: questionB.id, subjectId: subjectB.id, studentAnswer: "A", expectedAnswer: "B", category: "other" },
    });
    const toolsForA = createAiraTools(userA);

    try {
      const mistakes = await callTool<{ mistakes: { id: number }[] }>(toolsForA.get_mistakes, { status: "all" });
      assert.ok(!mistakes.mistakes.some((m) => m.id === mistakeB.id), "A's get_mistakes must never surface B's mistake");

      const weak = await callTool<{ weak: unknown[]; strong: unknown[] }>(toolsForA.get_weak_topics, { subjectId: subjectB.id });
      assert.equal(weak.weak.length + weak.strong.length, 0, "A's get_weak_topics scoped to B's subjectId must return nothing");

      const mastery = await callTool<{ topics: unknown[] }>(toolsForA.get_topic_mastery, { subjectId: subjectB.id });
      assert.equal(mastery.topics.length, 0, "A's get_topic_mastery scoped to B's subjectId must return nothing");
    } finally {
      await prisma.mistake.deleteMany({ where: { id: mistakeB.id } });
      await prisma.assessmentQuestion.deleteMany({ where: { id: questionB.id } });
      await prisma.assessment.deleteMany({ where: { id: assessmentB.id } });
      await prisma.subject.deleteMany({ where: { id: subjectB.id } });
    }
  });
}
