// Integration tests for the Skills & Growth Tracker against the real
// database, using clearly-marked isolated test rows cleaned up within each
// test — never touches real user data.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { createSkill, updateSkill, addSkillActivity, addSkillResource, deleteSkillResource, getSkillsWithProgress, getSkillDetails } from "@/lib/skills";
import { inferLinks, getRelevantConnections } from "@/lib/intelligenceGraph";
import { createAiraTools } from "@/lib/aiTools";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_SKILL__";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callTool<T>(tool: any, input: unknown): Promise<T> {
  return (await tool.execute(input, { toolCallId: "test", messages: [] })) as T;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("createSkill: creates a new skill with default status 'active'; a duplicate name dedupes instead of creating a second row", async () => {
    const userId = testUserId();
    const first = await createSkill(userId, { name: `${MARKER} Python` });
    try {
      assert.equal(first.skill.status, "active");
      assert.equal(first.deduped, false);

      const second = await createSkill(userId, { name: `${MARKER} python` }); // case-insensitive match
      assert.equal(second.deduped, true);
      assert.equal(second.skill.id, first.skill.id);

      const count = await prisma.skill.count({ where: { userId, name: { equals: `${MARKER} Python`, mode: "insensitive" } } });
      assert.equal(count, 1);
    } finally {
      await prisma.skill.delete({ where: { id: first.skill.id } });
    }
  });

  t.test("updateSkill: status changes persist; rejects a skill belonging to another user", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const skill = await createSkill(userId, { name: `${MARKER} Writing` });
    try {
      const updated = await updateSkill(userId, skill.skill.id, { status: "paused" });
      assert.ok(updated.ok);
      if (updated.ok) assert.equal(updated.skill.status, "paused");

      const forbidden = await updateSkill(otherUserId, skill.skill.id, { status: "achieved_milestone" });
      assert.equal(forbidden.ok, false);
      const row = await prisma.skill.findUnique({ where: { id: skill.skill.id } });
      assert.equal(row?.status, "paused", "the forbidden update must have had zero effect");
    } finally {
      await prisma.skill.delete({ where: { id: skill.skill.id } });
    }
  });

  t.test("addSkillActivity + getSkillsWithProgress: real activity count and total minutes, never estimated", async () => {
    const userId = testUserId();
    const skill = await createSkill(userId, { name: `${MARKER} Design` });
    try {
      await addSkillActivity(userId, skill.skill.id, { title: "Practiced layout", minutes: 30 });
      await addSkillActivity(userId, skill.skill.id, { title: "Read a chapter", minutes: 15 });

      const list = await getSkillsWithProgress(userId);
      const entry = list.find((s) => s.id === skill.skill.id);
      assert.equal(entry?.activityCount, 2);
      assert.equal(entry?.totalMinutes, 45);
    } finally {
      await prisma.skill.delete({ where: { id: skill.skill.id } });
    }
  });

  t.test("addSkillActivity: rejects a skillId that doesn't belong to this user", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const foreign = await createSkill(otherUserId, { name: `${MARKER} Foreign Skill` });
    try {
      const result = await addSkillActivity(userId, foreign.skill.id, { title: "should fail" });
      assert.equal(result.ok, false);
    } finally {
      await prisma.skill.delete({ where: { id: foreign.skill.id } });
    }
  });

  t.test("addSkillResource + deleteSkillResource: real CRUD, isolated per user", async () => {
    const userId = testUserId();
    const skill = await createSkill(userId, { name: `${MARKER} Research` });
    try {
      const resource = await addSkillResource(userId, skill.skill.id, { title: "A useful article", url: "https://example.com" });
      assert.ok(resource.ok);
      if (!resource.ok) return;

      const details = await getSkillDetails(userId, skill.skill.id);
      assert.equal(details?.resources.length, 1);

      const otherUserId = secondTestUserId();
      const deletedByWrongUser = await deleteSkillResource(otherUserId, resource.resource.id);
      assert.equal(deletedByWrongUser, false, "a different user must never be able to delete this resource");

      const deleted = await deleteSkillResource(userId, resource.resource.id);
      assert.equal(deleted, true);
    } finally {
      await prisma.skill.delete({ where: { id: skill.skill.id } });
    }
  });

  t.test("inferLinks: connects a skill to a goal/subject it genuinely relates to", async () => {
    const userId = testUserId();
    const subjectName = `${MARKER}Mathematics`;
    const subject = await prisma.subject.create({ data: { userId, name: subjectName } });
    const skill = await createSkill(userId, { name: `${MARKER} Algebra`, category: subjectName });
    try {
      await inferLinks(userId);
      const connections = await getRelevantConnections(userId, "skill", skill.skill.id);
      assert.ok(connections.some((c) => c.source.type === "subject" || c.target.type === "subject"));
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId, OR: [{ sourceId: skill.skill.id, sourceType: "skill" }, { targetId: skill.skill.id, targetType: "skill" }] } });
      await prisma.skill.delete({ where: { id: skill.skill.id } });
      await prisma.subject.delete({ where: { id: subject.id } });
    }
  });

  t.test("AI tool isolation: a user's skill tools can never read or mutate another user's skill", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const foreign = await createSkill(otherUserId, { name: `${MARKER} Foreign AI Skill` });
    try {
      const tools = createAiraTools(userId);
      const progress = await callTool<{ ok: boolean }>(tools.get_skill_progress, { skillId: foreign.skill.id });
      assert.equal(progress.ok, false);

      const activity = await callTool<{ ok: boolean }>(tools.add_skill_activity, { skillId: foreign.skill.id, title: "should fail" });
      assert.equal(activity.ok, false);
    } finally {
      await prisma.skill.delete({ where: { id: foreign.skill.id } });
    }
  });
}
