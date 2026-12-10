// Integration tests for the Personal Intelligence Graph against the real
// database, using clearly-marked isolated test rows cleaned up within each
// test — never touches real user data.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { inferLinks, createLink, confirmLink, rejectLink, getUserGraph, getRelevantConnections } from "@/lib/intelligenceGraph";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_GRAPH__";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("inferLinks: creates a link when a goal's text mentions a real subject name", async () => {
    const userId = testUserId();
    // The subject's full name must appear verbatim (as a whole word) inside the goal text —
    // so it's a single marker-prefixed token here, not "marker + space + name" (which would
    // never literally recur inside the goal title below).
    const subjectName = `${MARKER}Python`;
    const subject = await prisma.subject.create({ data: { userId, name: subjectName } });
    const goal = await prisma.goal.create({ data: { userId, title: `Build an AI project using ${subjectName}`, category: "project" } });
    try {
      const result = await inferLinks(userId);
      assert.ok(result.created >= 1, "must create at least one link");

      const links = await prisma.intelligenceLink.findMany({
        where: { userId, sourceType: "goal", sourceId: goal.id, targetType: "subject", targetId: subject.id },
      });
      assert.equal(links.length, 1, "exactly one edge between this goal and subject");
      assert.equal(links[0].source, "ai_inferred");
      assert.equal(links[0].status, "active");
      assert.ok(links[0].reason?.includes(subjectName), "reason must cite the real matched text");
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId, OR: [{ sourceId: goal.id }, { targetId: subject.id }] } });
      await prisma.goal.delete({ where: { id: goal.id } });
      await prisma.subject.delete({ where: { id: subject.id } });
    }
  });

  t.test("inferLinks: never matches a short/noisy subject name as a false positive", async () => {
    const userId = testUserId();
    // "At" is a real whole word that turns up constantly in ordinary text — exactly the
    // kind of short name the length guard exists to suppress, even though it IS a clean
    // word-boundary match (unlike "Go" inside "Going", which the \b regex already rejects
    // on its own and so wouldn't actually exercise this guard).
    const subject = await prisma.subject.create({ data: { userId, name: "At" } });
    const goal = await prisma.goal.create({ data: { userId, title: `${MARKER} Meet friends at the library`, category: "personal" } });
    try {
      await inferLinks(userId);
      const links = await prisma.intelligenceLink.findMany({
        where: { userId, sourceType: "goal", sourceId: goal.id, targetType: "subject", targetId: subject.id },
      });
      assert.equal(links.length, 0, "a short/fragment name must not produce a noisy link");
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId, OR: [{ sourceId: goal.id }, { targetId: subject.id }] } });
      await prisma.goal.delete({ where: { id: goal.id } });
      await prisma.subject.delete({ where: { id: subject.id } });
    }
  });

  t.test("inferLinks: idempotent — re-running does not create duplicate edges", async () => {
    const userId = testUserId();
    const subjectName = `${MARKER}Chemistry`;
    const subject = await prisma.subject.create({ data: { userId, name: subjectName } });
    const goal = await prisma.goal.create({ data: { userId, title: `Improve ${subjectName} marks`, category: "academic" } });
    try {
      await inferLinks(userId);
      await inferLinks(userId);
      const links = await prisma.intelligenceLink.findMany({
        where: { userId, sourceType: "goal", sourceId: goal.id, targetType: "subject", targetId: subject.id },
      });
      assert.equal(links.length, 1, "running inferLinks twice must never duplicate the same edge");
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId, OR: [{ sourceId: goal.id }, { targetId: subject.id }] } });
      await prisma.goal.delete({ where: { id: goal.id } });
      await prisma.subject.delete({ where: { id: subject.id } });
    }
  });

  t.test("inferLinks: a rejected suggestion is never recreated on a later run", async () => {
    const userId = testUserId();
    const subjectName = `${MARKER}Biology`;
    const subject = await prisma.subject.create({ data: { userId, name: subjectName } });
    const goal = await prisma.goal.create({ data: { userId, title: `Revise ${subjectName} before exams`, category: "academic" } });
    try {
      await inferLinks(userId);
      const [link] = await prisma.intelligenceLink.findMany({
        where: { userId, sourceType: "goal", sourceId: goal.id, targetType: "subject", targetId: subject.id },
      });
      assert.ok(link, "precondition: a link must exist before rejecting it");
      const rejected = await rejectLink(userId, link.id);
      assert.equal(rejected, true);

      await inferLinks(userId);
      const after = await prisma.intelligenceLink.findMany({
        where: { userId, sourceType: "goal", sourceId: goal.id, targetType: "subject", targetId: subject.id },
      });
      assert.equal(after.length, 1, "still only one row");
      assert.equal(after[0].status, "rejected", "rejected status must be preserved, never recreated as active");
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId, OR: [{ sourceId: goal.id }, { targetId: subject.id }] } });
      await prisma.goal.delete({ where: { id: goal.id } });
      await prisma.subject.delete({ where: { id: subject.id } });
    }
  });

  t.test("createLink: user-explicit links are confirmed with no confidence score, and upsert instead of duplicating", async () => {
    const userId = testUserId();
    const subjectA = await prisma.subject.create({ data: { userId, name: `${MARKER} Physics A` } });
    const goal = await prisma.goal.create({ data: { userId, title: `${MARKER} explicit link goal`, category: "academic" } });
    try {
      const first = await createLink(userId, { sourceType: "goal", sourceId: goal.id, targetType: "subject", targetId: subjectA.id });
      assert.equal(first.ok, true);
      const second = await createLink(userId, { sourceType: "goal", sourceId: goal.id, targetType: "subject", targetId: subjectA.id, reason: "updated reason" });
      assert.equal(second.ok, true);

      const links = await prisma.intelligenceLink.findMany({ where: { userId, sourceType: "goal", sourceId: goal.id, targetType: "subject", targetId: subjectA.id } });
      assert.equal(links.length, 1, "repeated createLink with same pair must upsert, not duplicate");
      assert.equal(links[0].source, "user_explicit");
      assert.equal(links[0].status, "confirmed");
      assert.equal(links[0].confidence, null);
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId, sourceId: goal.id } });
      await prisma.goal.delete({ where: { id: goal.id } });
      await prisma.subject.delete({ where: { id: subjectA.id } });
    }
  });

  t.test("createLink: rejects a link to an entity that doesn't belong to this user", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const foreignSubject = await prisma.subject.create({ data: { userId: otherUserId, name: `${MARKER} Not Mine` } });
    const goal = await prisma.goal.create({ data: { userId, title: `${MARKER} cross-user attempt`, category: "other" } });
    try {
      const result = await createLink(userId, { sourceType: "goal", sourceId: goal.id, targetType: "subject", targetId: foreignSubject.id });
      assert.equal(result.ok, false, "must refuse to link to another user's entity");
    } finally {
      await prisma.goal.delete({ where: { id: goal.id } });
      await prisma.subject.delete({ where: { id: foreignSubject.id } });
    }
  });

  t.test("getUserGraph: excludes rejected edges but includes active and confirmed ones", async () => {
    const userId = testUserId();
    const subject = await prisma.subject.create({ data: { userId, name: `${MARKER} History` } });
    const goalKeep = await prisma.goal.create({ data: { userId, title: `${MARKER} keep goal`, category: "other" } });
    const goalReject = await prisma.goal.create({ data: { userId, title: `${MARKER} reject goal`, category: "other" } });
    try {
      const kept = await createLink(userId, { sourceType: "goal", sourceId: goalKeep.id, targetType: "subject", targetId: subject.id });
      const toReject = await createLink(userId, { sourceType: "goal", sourceId: goalReject.id, targetType: "subject", targetId: subject.id });
      assert.ok(kept.ok && toReject.ok);
      if (toReject.ok) await rejectLink(userId, toReject.id);

      const graph = await getUserGraph(userId);
      const ids = graph.map((e) => e.id);
      assert.ok(kept.ok && ids.includes(kept.id), "confirmed edge must be included");
      assert.ok(toReject.ok && !ids.includes(toReject.id), "rejected edge must be excluded");
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId, targetId: subject.id, targetType: "subject" } });
      await prisma.goal.deleteMany({ where: { id: { in: [goalKeep.id, goalReject.id] } } });
      await prisma.subject.delete({ where: { id: subject.id } });
    }
  });

  t.test("getRelevantConnections: finds edges on either side of the given entity", async () => {
    const userId = testUserId();
    const subject = await prisma.subject.create({ data: { userId, name: `${MARKER} Economics` } });
    const goal = await prisma.goal.create({ data: { userId, title: `${MARKER} econ goal`, category: "academic" } });
    try {
      const link = await createLink(userId, { sourceType: "goal", sourceId: goal.id, targetType: "subject", targetId: subject.id });
      assert.ok(link.ok);

      const fromSubjectSide = await getRelevantConnections(userId, "subject", subject.id);
      assert.ok(link.ok && fromSubjectSide.some((e) => e.id === link.id), "must find the edge when queried from the target side too");
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId, sourceId: goal.id } });
      await prisma.goal.delete({ where: { id: goal.id } });
      await prisma.subject.delete({ where: { id: subject.id } });
    }
  });

  t.test("confirmLink/rejectLink: never affects another user's link even with the same link id pattern", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const subject = await prisma.subject.create({ data: { userId: otherUserId, name: `${MARKER} Other User Subject` } });
    const goal = await prisma.goal.create({ data: { userId: otherUserId, title: `${MARKER} other user goal`, category: "other" } });
    try {
      const link = await createLink(otherUserId, { sourceType: "goal", sourceId: goal.id, targetType: "subject", targetId: subject.id });
      assert.ok(link.ok);
      if (!link.ok) return;

      const confirmedByWrongUser = await confirmLink(userId, link.id);
      assert.equal(confirmedByWrongUser, false, "a different user must never be able to confirm this link");
      const rejectedByWrongUser = await rejectLink(userId, link.id);
      assert.equal(rejectedByWrongUser, false, "a different user must never be able to reject this link");

      const row = await prisma.intelligenceLink.findUnique({ where: { id: link.id } });
      assert.equal(row?.status, "confirmed", "the link's real owner's status must be untouched");
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId: otherUserId, sourceId: goal.id } });
      await prisma.goal.delete({ where: { id: goal.id } });
      await prisma.subject.delete({ where: { id: subject.id } });
    }
  });
}
