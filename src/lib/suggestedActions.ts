// Context-to-Action Engine — this file runs NO recommendation logic of its
// own. It only wraps signals OTHER systems already computed (goals.ts,
// projects.ts, weakness.ts, knowledgeSearch.ts, intelligenceGraph.ts) into
// persisted, dismissible suggestions. Accepting a suggestion never executes
// anything by itself — it only tells the UI/chat which existing
// propose-then-confirm flow to open (create_milestone, create_project_task,
// etc.), so nothing is ever silently created or modified. The unique
// constraint on (userId, kind, sourceType, sourceId) is the real
// "never repeat a dismissed suggestion" guarantee.
import { prisma } from "@/lib/db";
import { getGoalsWithProgress } from "@/lib/goals";
import { getProjectsWithProgress } from "@/lib/projects";
import { computeWeaknessAnalysis } from "@/lib/weakness";
import { getRelevantConnections } from "@/lib/intelligenceGraph";

export const SUGGESTION_KINDS = [
  "propose_milestones",
  "revisit_stale_project",
  "unblock_project",
  "practice_weak_topic",
  "review_document",
] as const;
export type SuggestionKind = (typeof SUGGESTION_KINDS)[number];

type Candidate = { kind: SuggestionKind; sourceType: string; sourceId: number; title: string; reason: string };

async function collectCandidates(userId: string): Promise<Candidate[]> {
  const candidates: Candidate[] = [];

  const [goals, projects, weakNodes, documents] = await Promise.all([
    getGoalsWithProgress(userId, "active"),
    getProjectsWithProgress(userId, "active"),
    computeWeaknessAnalysis(userId),
    prisma.document.findMany({ where: { userId, status: "ready", archived: false }, select: { id: true, fileName: true } }),
  ]);

  for (const goal of goals) {
    if (goal.milestones.length === 0) {
      candidates.push({ kind: "propose_milestones", sourceType: "goal", sourceId: goal.id, title: `Break "${goal.title}" into milestones`, reason: `This goal has no milestones yet.` });
    }
  }

  for (const project of projects) {
    if (project.isStale) {
      candidates.push({ kind: "revisit_stale_project", sourceType: "project", sourceId: project.id, title: `Revisit "${project.name}"`, reason: `No activity in ${project.daysSinceActivity} days.` });
    }
    if (project.blockedTaskCount > 0) {
      candidates.push({ kind: "unblock_project", sourceType: "project", sourceId: project.id, title: `Unblock tasks on "${project.name}"`, reason: `${project.blockedTaskCount} task(s) are currently blocked.` });
    }
  }

  const weak = weakNodes.filter((n) => n.status === "weak").slice(0, 5);
  for (const node of weak) {
    const sourceId = node.topicId ?? node.chapterId;
    const sourceType = node.topicId ? "topic" : "chapter";
    const label = node.topicName ?? node.chapterName;
    candidates.push({ kind: "practice_weak_topic", sourceType, sourceId, title: `Practice "${label}" (${node.subjectName})`, reason: `Flagged weak from real assessment evidence.` });
  }

  for (const doc of documents) {
    const connections = await getRelevantConnections(userId, "document", doc.id);
    if (connections.length === 0) {
      candidates.push({ kind: "review_document", sourceType: "document", sourceId: doc.id, title: `Review "${doc.fileName}"`, reason: `Uploaded but not yet connected to any goal, subject, or project.` });
    }
  }

  return candidates;
}

/** Re-runs the real signal checks and upserts any new suggestion — never recreates one the user already responded to. Safe to call anytime (e.g. on dashboard load). */
export async function generateSuggestions(userId: string): Promise<{ created: number }> {
  const candidates = await collectCandidates(userId);
  let created = 0;
  for (const c of candidates) {
    const existing = await prisma.suggestedAction.findUnique({
      where: { userId_kind_sourceType_sourceId: { userId, kind: c.kind, sourceType: c.sourceType, sourceId: c.sourceId } },
    });
    if (existing) continue; // already suggested before (pending, accepted, or dismissed) — never recreate
    await prisma.suggestedAction.create({ data: { userId, kind: c.kind, sourceType: c.sourceType, sourceId: c.sourceId, title: c.title, reason: c.reason } });
    created++;
  }
  return { created };
}

export async function getPendingSuggestions(userId: string, limit = 10) {
  return prisma.suggestedAction.findMany({ where: { userId, status: "pending" }, orderBy: { createdAt: "desc" }, take: limit });
}

export async function respondToSuggestion(userId: string, id: number, status: "accepted" | "dismissed"): Promise<boolean> {
  const existing = await prisma.suggestedAction.findFirst({ where: { id, userId } });
  if (!existing) return false;
  await prisma.suggestedAction.update({ where: { id }, data: { status, respondedAt: new Date() } });
  return true;
}
