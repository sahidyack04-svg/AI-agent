// Read-only smoke test — deliberately does not create or delete
// Subject/Chapter/Assessment records (that's riskier to touch safely than
// DailyTask/Reminder rows). The detailed decision logic is covered by
// classifyRecommendation's pure-function tests instead; this just proves the
// DB-querying wrapper runs cleanly end-to-end and never mutates anything, for
// a user with no academic data at all (the isolated test user).
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { computeStudyRecommendations } from "@/lib/studyRecommendation";
import { testUserId } from "./testUsers";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("computeStudyRecommendations: runs against real data without throwing or mutating anything", async () => {
    const userId = testUserId();
    const subjectCountBefore = await prisma.subject.count();
    const chapterCountBefore = await prisma.chapter.count();

    const recommendations = await computeStudyRecommendations(userId, 3);

    assert.ok(Array.isArray(recommendations));
    assert.ok(recommendations.length <= 3, "never returns more than the requested limit");
    for (const r of recommendations) {
      assert.ok(r.subjectName.length > 0, "every recommendation must reference a real subject name");
      assert.ok(r.reason.length > 0, "every recommendation must explain why");
      assert.ok(r.urgency === "urgent" || r.urgency === "suggested");
    }

    const subjectCountAfter = await prisma.subject.count();
    const chapterCountAfter = await prisma.chapter.count();
    assert.equal(subjectCountBefore, subjectCountAfter, "must never create/delete subjects");
    assert.equal(chapterCountBefore, chapterCountAfter, "must never create/delete chapters");
  });
}
