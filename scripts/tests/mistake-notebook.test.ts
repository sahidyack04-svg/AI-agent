// Integration test against the real database, using clearly-marked isolated
// test rows that are created and deleted within this test only.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { recordMistake, resolveMistakeForQuestion, getMistakes } from "@/lib/mistakes";
import { computeTopicMastery } from "@/lib/mastery";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_MISTAKE__";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("recordMistake: a wrong answer creates a Mistake row; the same question answered wrong again updates it, not duplicates it", async () => {
    const userId = testUserId();
    const subject = await prisma.subject.create({ data: { userId, name: `${MARKER} Subject ${Date.now()}` } });
    const assessment = await prisma.assessment.create({ data: { userId, subjectId: subject.id, kind: "practice", status: "in_progress" } });
    const question = await prisma.assessmentQuestion.create({
      data: { userId, assessmentId: assessment.id, type: "mcq", prompt: `${MARKER} q`, correctAnswer: "B", maxScore: 1, order: 0 },
    });

    try {
      await recordMistake(userId, { questionId: question.id, subjectId: subject.id, topicId: null, studentAnswer: "A", expectedAnswer: "B", category: "other" });
      const first = await prisma.mistake.findMany({ where: { userId, questionId: question.id } });
      assert.equal(first.length, 1, "exactly one Mistake row must exist after the first wrong answer");

      await recordMistake(userId, { questionId: question.id, subjectId: subject.id, topicId: null, studentAnswer: "C", expectedAnswer: "B", category: "misreading" });
      const second = await prisma.mistake.findMany({ where: { userId, questionId: question.id } });
      assert.equal(second.length, 1, "a second wrong answer on the SAME question must update the existing row, never create a duplicate");
      assert.equal(second[0].studentAnswer, "C");
      assert.equal(second[0].category, "misreading");
      assert.equal(second[0].reviewStatus, "unresolved");

      await resolveMistakeForQuestion(userId, question.id);
      const resolved = await prisma.mistake.findUnique({ where: { id: second[0].id } });
      assert.equal(resolved?.reviewStatus, "resolved", "resolveMistakeForQuestion must mark it resolved");
      assert.ok(resolved?.resolvedAt, "resolvedAt must be set once resolved");

      // A fresh wrong attempt after being resolved reopens it — it clearly wasn't actually fixed.
      await recordMistake(userId, { questionId: question.id, subjectId: subject.id, topicId: null, studentAnswer: "A", expectedAnswer: "B", category: "other" });
      const reopened = await prisma.mistake.findUnique({ where: { id: second[0].id } });
      assert.equal(reopened?.reviewStatus, "unresolved", "a new wrong attempt must reopen a previously-resolved mistake");

      const list = await getMistakes(userId, { status: "unresolved" });
      assert.ok(list.some((m) => m.id === second[0].id), "getMistakes must surface the reopened mistake");
    } finally {
      await prisma.mistake.deleteMany({ where: { questionId: question.id } });
      await prisma.assessmentQuestion.deleteMany({ where: { id: question.id } });
      await prisma.assessment.deleteMany({ where: { id: assessment.id } });
      await prisma.subject.deleteMany({ where: { id: subject.id } });
    }
  });

  t.test("getMistakes: user A's query never returns user B's mistake", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    const subjectA = await prisma.subject.create({ data: { userId: userA, name: `${MARKER} A subject ${Date.now()}` } });
    const subjectB = await prisma.subject.create({ data: { userId: userB, name: `${MARKER} B subject ${Date.now()}` } });
    const assessmentA = await prisma.assessment.create({ data: { userId: userA, subjectId: subjectA.id, kind: "practice", status: "in_progress" } });
    const assessmentB = await prisma.assessment.create({ data: { userId: userB, subjectId: subjectB.id, kind: "practice", status: "in_progress" } });
    const questionA = await prisma.assessmentQuestion.create({ data: { userId: userA, assessmentId: assessmentA.id, type: "mcq", prompt: `${MARKER} A q`, correctAnswer: "B", maxScore: 1, order: 0 } });
    const questionB = await prisma.assessmentQuestion.create({ data: { userId: userB, assessmentId: assessmentB.id, type: "mcq", prompt: `${MARKER} B q`, correctAnswer: "B", maxScore: 1, order: 0 } });

    try {
      await recordMistake(userA, { questionId: questionA.id, subjectId: subjectA.id, topicId: null, studentAnswer: "A", expectedAnswer: "B", category: "other" });
      await recordMistake(userB, { questionId: questionB.id, subjectId: subjectB.id, topicId: null, studentAnswer: "A", expectedAnswer: "B", category: "other" });

      const forA = await getMistakes(userA, { status: "unresolved" });
      assert.ok(forA.some((m) => m.question.assessmentId === assessmentA.id), "A's mistakes must include A's own");
      assert.ok(!forA.some((m) => m.question.assessmentId === assessmentB.id), "A's mistakes must never include B's");
    } finally {
      await prisma.mistake.deleteMany({ where: { questionId: { in: [questionA.id, questionB.id] } } });
      await prisma.assessmentQuestion.deleteMany({ where: { id: { in: [questionA.id, questionB.id] } } });
      await prisma.assessment.deleteMany({ where: { id: { in: [assessmentA.id, assessmentB.id] } } });
      await prisma.subject.deleteMany({ where: { id: { in: [subjectA.id, subjectB.id] } } });
    }
  });

  t.test("computeTopicMastery: zero evidence + pending status -> not_started; zero evidence + studying -> learning", async () => {
    const userId = testUserId();
    const subject = await prisma.subject.create({ data: { userId, name: `${MARKER} Mastery Subject ${Date.now()}` } });
    const chapterPending = await prisma.chapter.create({ data: { userId, subjectId: subject.id, name: `${MARKER} pending chapter`, order: 0, status: "pending" } });
    const chapterStudying = await prisma.chapter.create({ data: { userId, subjectId: subject.id, name: `${MARKER} studying chapter`, order: 1, status: "studying" } });

    try {
      const nodes = await computeTopicMastery(userId, subject.id);
      const pendingNode = nodes.find((n) => n.chapterId === chapterPending.id);
      const studyingNode = nodes.find((n) => n.chapterId === chapterStudying.id);
      assert.equal(pendingNode?.status, "not_started");
      assert.equal(studyingNode?.status, "learning");
    } finally {
      await prisma.chapter.deleteMany({ where: { id: { in: [chapterPending.id, chapterStudying.id] } } });
      await prisma.subject.deleteMany({ where: { id: subject.id } });
    }
  });

  t.test("computeTopicMastery: a single strong attempt is 'developing', not 'mastered' — mastery requires repeated evidence", async () => {
    const userId = testUserId();
    const subject = await prisma.subject.create({ data: { userId, name: `${MARKER} Repeat Subject ${Date.now()}` } });
    const chapter = await prisma.chapter.create({ data: { userId, subjectId: subject.id, name: `${MARKER} chapter`, order: 0, status: "studying" } });
    const assessment = await prisma.assessment.create({ data: { userId, subjectId: subject.id, kind: "practice", status: "completed" } });
    const q1 = await prisma.assessmentQuestion.create({
      data: { userId, assessmentId: assessment.id, chapterId: chapter.id, type: "mcq", prompt: `${MARKER} q1`, correctAnswer: "B", maxScore: 1, order: 0, studentAnswer: "B", isCorrect: true, answeredAt: new Date() },
    });

    try {
      const nodesAfterOne = await computeTopicMastery(userId, subject.id);
      const nodeAfterOne = nodesAfterOne.find((n) => n.chapterId === chapter.id);
      assert.notEqual(nodeAfterOne?.status, "mastered", "a single correct attempt must never be classified as mastered");

      // Add two more correct attempts — now there's repeated strong evidence.
      const q2 = await prisma.assessmentQuestion.create({
        data: { userId, assessmentId: assessment.id, chapterId: chapter.id, type: "mcq", prompt: `${MARKER} q2`, correctAnswer: "B", maxScore: 1, order: 1, studentAnswer: "B", isCorrect: true, answeredAt: new Date() },
      });
      const q3 = await prisma.assessmentQuestion.create({
        data: { userId, assessmentId: assessment.id, chapterId: chapter.id, type: "mcq", prompt: `${MARKER} q3`, correctAnswer: "B", maxScore: 1, order: 2, studentAnswer: "B", isCorrect: true, answeredAt: new Date() },
      });

      const nodesAfterThree = await computeTopicMastery(userId, subject.id);
      const nodeAfterThree = nodesAfterThree.find((n) => n.chapterId === chapter.id);
      assert.equal(nodeAfterThree?.status, "mastered", "repeated strong evidence (3 correct attempts) must classify as mastered");

      await prisma.assessmentQuestion.deleteMany({ where: { id: { in: [q2.id, q3.id] } } });
    } finally {
      await prisma.assessmentQuestion.deleteMany({ where: { id: q1.id } });
      await prisma.assessment.deleteMany({ where: { id: assessment.id } });
      await prisma.chapter.deleteMany({ where: { id: chapter.id } });
      await prisma.subject.deleteMany({ where: { id: subject.id } });
    }
  });
}
