// Skills & Growth Tracker — status NEVER implies verified mastery. Progress
// is always a real count of logged activities/minutes, never a confidence
// score inferred from conversation.
import { prisma } from "@/lib/db";

export const SKILL_STATUSES = ["active", "paused", "achieved_milestone"] as const;
export type SkillStatus = (typeof SKILL_STATUSES)[number];

export const SKILL_ACTIVITY_KINDS = ["learning_plan", "practice", "project", "review"] as const;
export type SkillActivityKind = (typeof SKILL_ACTIVITY_KINDS)[number];

export async function createSkill(userId: string, input: { name: string; category?: string; targetLevel?: string }) {
  const existing = await prisma.skill.findFirst({ where: { userId, name: { equals: input.name, mode: "insensitive" } } });
  if (existing) return { ok: true as const, skill: existing, deduped: true };
  const skill = await prisma.skill.create({ data: { userId, name: input.name, category: input.category ?? null, targetLevel: input.targetLevel ?? null } });
  return { ok: true as const, skill, deduped: false };
}

export async function updateSkill(userId: string, skillId: number, patch: Partial<{ status: SkillStatus; targetLevel: string | null; category: string | null }>) {
  const existing = await prisma.skill.findFirst({ where: { id: skillId, userId } });
  if (!existing) return { ok: false as const, error: "No skill with that id exists." };
  const skill = await prisma.skill.update({ where: { id: skillId }, data: patch });
  return { ok: true as const, skill };
}

export async function addSkillActivity(userId: string, skillId: number, input: { title: string; kind?: SkillActivityKind; minutes?: number; notes?: string }) {
  const skill = await prisma.skill.findFirst({ where: { id: skillId, userId } });
  if (!skill) return { ok: false as const, error: "No skill with that id exists." };
  const activity = await prisma.skillActivity.create({ data: { userId, skillId, title: input.title, kind: input.kind ?? "practice", minutes: input.minutes ?? null, notes: input.notes ?? null } });
  await prisma.skill.update({ where: { id: skillId }, data: { updatedAt: new Date() } });
  return { ok: true as const, activity };
}

export async function addSkillResource(userId: string, skillId: number, input: { title: string; url?: string; notes?: string }) {
  const skill = await prisma.skill.findFirst({ where: { id: skillId, userId } });
  if (!skill) return { ok: false as const, error: "No skill with that id exists." };
  const resource = await prisma.skillResource.create({ data: { userId, skillId, title: input.title, url: input.url ?? null, notes: input.notes ?? null } });
  return { ok: true as const, resource };
}

export async function deleteSkillResource(userId: string, resourceId: number): Promise<boolean> {
  const existing = await prisma.skillResource.findFirst({ where: { id: resourceId, userId } });
  if (!existing) return false;
  await prisma.skillResource.delete({ where: { id: resourceId } });
  return true;
}

export async function getSkillsWithProgress(userId: string, status?: SkillStatus) {
  const skills = await prisma.skill.findMany({
    where: { userId, ...(status ? { status } : {}) },
    include: { activities: { select: { minutes: true, completedAt: true } }, resources: { select: { id: true } } },
    orderBy: { updatedAt: "desc" },
  });
  return skills.map((s) => ({
    id: s.id,
    name: s.name,
    category: s.category,
    status: s.status,
    targetLevel: s.targetLevel,
    activityCount: s.activities.length,
    totalMinutes: s.activities.reduce((sum, a) => sum + (a.minutes ?? 0), 0),
    resourceCount: s.resources.length,
    lastActivityAt: s.activities.length > 0 ? s.activities.reduce((latest, a) => (a.completedAt > latest ? a.completedAt : latest), s.activities[0].completedAt) : null,
  }));
}

export async function getSkillDetails(userId: string, skillId: number) {
  return prisma.skill.findFirst({
    where: { id: skillId, userId },
    include: { activities: { orderBy: { completedAt: "desc" } }, resources: { orderBy: { createdAt: "desc" } } },
  });
}
