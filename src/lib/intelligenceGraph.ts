// Personal Intelligence Graph — connects the user's own entities (goals,
// subjects, memories, tasks, milestones, interests) so AIRA can answer "how
// does this connect to what I'm already doing" instead of treating every
// record in isolation. Two kinds of edges, same source/confidence
// distinction MemoryEntry already uses (see src/lib/memoryStore.ts):
//   - "user_explicit": the user directly said these are connected. Always
//     status "confirmed", confidence null (not a guess).
//   - "ai_inferred": found by inferLinks()'s deterministic word-boundary
//     matching below — NEVER an LLM guess, so the "reason" shown to the user
//     is always a real, checkable fact ("both mention 'Python'"), not a
//     fabricated explanation. Starts status "active" (a visible, dismissible
//     suggestion) until the user confirms or rejects it.
import { prisma } from "@/lib/db";

export const ENTITY_TYPES = [
  "goal",
  "subject",
  "topic",
  "memory",
  "task",
  "milestone",
  "interest",
  "project",
  "project_milestone",
  "project_task",
  "document",
  "decision",
  "skill",
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export const LINK_RELATIONS = ["relates_to", "supports", "part_of", "mentions"] as const;
export type LinkRelation = (typeof LINK_RELATIONS)[number];

export type GraphNode = { type: EntityType; id: number; label: string };
export type GraphEdge = {
  id: number;
  source: GraphNode;
  target: GraphNode;
  relation: string;
  reason: string | null;
  confidence: number | null;
  linkSource: "user_explicit" | "ai_inferred";
  status: "active" | "confirmed" | "rejected";
  createdAt: Date;
};

// Minimum matched-name length before it counts as a real signal — short
// names (e.g. a 2-letter subject code) would match almost any text and
// produce noisy, low-trust links.
const MIN_MATCH_LENGTH = 4;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word, case-insensitive containment check — the only signal inferLinks() uses, so every "reason" it produces is a real, checkable match. */
function containsWholeWord(haystack: string, needle: string): boolean {
  if (needle.trim().length < MIN_MATCH_LENGTH) return false;
  const pattern = new RegExp(`\\b${escapeRegExp(needle.trim())}\\b`, "i");
  return pattern.test(haystack);
}

async function resolveNode(userId: string, type: EntityType, id: number): Promise<GraphNode | null> {
  switch (type) {
    case "goal": {
      const row = await prisma.goal.findFirst({ where: { id, userId }, select: { title: true } });
      return row ? { type, id, label: row.title } : null;
    }
    case "subject": {
      const row = await prisma.subject.findFirst({ where: { id, userId }, select: { name: true } });
      return row ? { type, id, label: row.name } : null;
    }
    case "topic": {
      const row = await prisma.topic.findFirst({ where: { id, userId }, select: { name: true } });
      return row ? { type, id, label: row.name } : null;
    }
    case "memory": {
      const row = await prisma.memoryEntry.findFirst({ where: { id, userId }, select: { label: true } });
      return row ? { type, id, label: row.label } : null;
    }
    case "task": {
      const row = await prisma.dailyTask.findFirst({ where: { id, userId }, select: { title: true } });
      return row ? { type, id, label: row.title } : null;
    }
    case "milestone": {
      const row = await prisma.milestone.findFirst({ where: { id, userId }, select: { title: true } });
      return row ? { type, id, label: row.title } : null;
    }
    case "interest": {
      const row = await prisma.interest.findFirst({ where: { id, userId }, select: { label: true } });
      return row ? { type, id, label: row.label } : null;
    }
    case "project": {
      const row = await prisma.project.findFirst({ where: { id, userId }, select: { name: true } });
      return row ? { type, id, label: row.name } : null;
    }
    case "project_milestone": {
      const row = await prisma.projectMilestone.findFirst({ where: { id, userId }, select: { title: true } });
      return row ? { type, id, label: row.title } : null;
    }
    case "project_task": {
      const row = await prisma.projectTask.findFirst({ where: { id, userId }, select: { title: true } });
      return row ? { type, id, label: row.title } : null;
    }
    case "document": {
      const row = await prisma.document.findFirst({ where: { id, userId }, select: { fileName: true } });
      return row ? { type, id, label: row.fileName } : null;
    }
    case "decision": {
      const row = await prisma.decision.findFirst({ where: { id, userId }, select: { question: true } });
      return row ? { type, id, label: row.question } : null;
    }
    case "skill": {
      const row = await prisma.skill.findFirst({ where: { id, userId }, select: { name: true } });
      return row ? { type, id, label: row.name } : null;
    }
    default:
      return null;
  }
}

async function hydrateEdges(
  userId: string,
  rows: { id: number; sourceType: string; sourceId: number; targetType: string; targetId: number; relation: string; reason: string | null; confidence: number | null; source: string; status: string; createdAt: Date }[],
): Promise<GraphEdge[]> {
  const edges: GraphEdge[] = [];
  for (const row of rows) {
    const [source, target] = await Promise.all([
      resolveNode(userId, row.sourceType as EntityType, row.sourceId),
      resolveNode(userId, row.targetType as EntityType, row.targetId),
    ]);
    // Either side can disappear (entity deleted) after the link was created —
    // skip rather than show a broken/dangling connection.
    if (!source || !target) continue;
    edges.push({
      id: row.id,
      source,
      target,
      relation: row.relation,
      reason: row.reason,
      confidence: row.confidence,
      linkSource: row.source as "user_explicit" | "ai_inferred",
      status: row.status as "active" | "confirmed" | "rejected",
      createdAt: row.createdAt,
    });
  }
  return edges;
}

/** Full connection graph for the dashboard — excludes rejected suggestions. */
export async function getUserGraph(userId: string, limit = 50): Promise<GraphEdge[]> {
  const rows = await prisma.intelligenceLink.findMany({
    where: { userId, status: { not: "rejected" } },
    orderBy: [{ status: "desc" }, { confidence: "desc" }, { createdAt: "desc" }],
    take: limit,
  });
  return hydrateEdges(userId, rows);
}

/** Connections touching one specific entity — used by the get_connections AI tool and the "related to this" UI. */
export async function getRelevantConnections(userId: string, type: EntityType, id: number): Promise<GraphEdge[]> {
  const rows = await prisma.intelligenceLink.findMany({
    where: {
      userId,
      status: { not: "rejected" },
      OR: [
        { sourceType: type, sourceId: id },
        { targetType: type, targetId: id },
      ],
    },
    orderBy: [{ confidence: "desc" }, { createdAt: "desc" }],
    take: 20,
  });
  return hydrateEdges(userId, rows);
}

/** User-stated connection — always confirmed, never a guess. */
export async function createLink(
  userId: string,
  input: { sourceType: EntityType; sourceId: number; targetType: EntityType; targetId: number; relation?: LinkRelation; reason?: string },
): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const [source, target] = await Promise.all([
    resolveNode(userId, input.sourceType, input.sourceId),
    resolveNode(userId, input.targetType, input.targetId),
  ]);
  if (!source || !target) return { ok: false, error: "One or both entities don't exist for this user." };

  const relation = input.relation ?? "relates_to";
  const link = await prisma.intelligenceLink.upsert({
    where: {
      userId_sourceType_sourceId_targetType_targetId_relation: {
        userId,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        targetType: input.targetType,
        targetId: input.targetId,
        relation,
      },
    },
    update: { source: "user_explicit", status: "confirmed", confidence: null, reason: input.reason ?? null },
    create: {
      userId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      targetType: input.targetType,
      targetId: input.targetId,
      relation,
      reason: input.reason ?? null,
      source: "user_explicit",
      status: "confirmed",
      confidence: null,
    },
  });
  return { ok: true, id: link.id };
}

export async function confirmLink(userId: string, id: number): Promise<boolean> {
  const existing = await prisma.intelligenceLink.findFirst({ where: { id, userId } });
  if (!existing) return false;
  await prisma.intelligenceLink.update({ where: { id }, data: { status: "confirmed" } });
  return true;
}

export async function rejectLink(userId: string, id: number): Promise<boolean> {
  const existing = await prisma.intelligenceLink.findFirst({ where: { id, userId } });
  if (!existing) return false;
  await prisma.intelligenceLink.update({ where: { id }, data: { status: "rejected" } });
  return true;
}

export async function deleteLink(userId: string, id: number): Promise<boolean> {
  const existing = await prisma.intelligenceLink.findFirst({ where: { id, userId } });
  if (!existing) return false;
  await prisma.intelligenceLink.delete({ where: { id } });
  return true;
}

type Candidate = { sourceType: EntityType; sourceId: number; targetType: EntityType; targetId: number; reason: string; confidence: number };

/**
 * Deterministic heuristic pass — never calls an AI model. Looks for one
 * entity's name/title appearing as a whole word inside another entity's
 * text, which is a real, checkable fact, not a guess. Safe to re-run anytime
 * (e.g. after the user edits a goal or adds a memory): existing "active"
 * suggestions are refreshed, "rejected" ones are never recreated (respects
 * the user's past dismissal), and "confirmed" ones are left untouched.
 */
export async function inferLinks(userId: string): Promise<{ created: number; refreshed: number; consideredPairs: number }> {
  const [goals, subjects, interests, memories, projects, documents, decisions, skills] = await Promise.all([
    prisma.goal.findMany({ where: { userId, status: "active" }, select: { id: true, title: true, description: true } }),
    prisma.subject.findMany({ where: { userId, confirmed: true }, select: { id: true, name: true } }),
    prisma.interest.findMany({ where: { userId }, select: { id: true, label: true } }),
    prisma.memoryEntry.findMany({ where: { userId }, select: { id: true, label: true, content: true } }),
    prisma.project.findMany({
      where: { userId, status: { in: ["planning", "active", "paused"] } },
      select: { id: true, name: true, description: true, objective: true, expectedOutcome: true, technologies: true },
    }),
    prisma.document.findMany({ where: { userId, status: "ready", archived: false }, select: { id: true, fileName: true, extractedText: true } }),
    prisma.decision.findMany({ where: { userId }, select: { id: true, question: true, options: true, prioritiesConsidered: true } }),
    prisma.skill.findMany({ where: { userId, status: { not: "paused" } }, select: { id: true, name: true, category: true, targetLevel: true } }),
  ]);

  const candidates: Candidate[] = [];

  for (const goal of goals) {
    const goalText = `${goal.title} ${goal.description ?? ""}`;
    for (const subject of subjects) {
      if (containsWholeWord(goalText, subject.name)) {
        candidates.push({
          sourceType: "goal",
          sourceId: goal.id,
          targetType: "subject",
          targetId: subject.id,
          reason: `Goal "${goal.title}" mentions the subject "${subject.name}".`,
          confidence: 0.7,
        });
      }
    }
  }

  // Project <-> goal/subject/interest — same deterministic word-match rule,
  // e.g. a "Learn Python" goal and an "AI project using Python" project both
  // containing "Python" is a real, checkable fact, never a guessed link.
  for (const project of projects) {
    const projectText = `${project.name} ${project.description ?? ""} ${project.objective ?? ""} ${project.expectedOutcome ?? ""} ${project.technologies ?? ""}`;
    for (const goal of goals) {
      if (containsWholeWord(projectText, goal.title)) {
        candidates.push({
          sourceType: "project",
          sourceId: project.id,
          targetType: "goal",
          targetId: goal.id,
          reason: `Project "${project.name}" mentions the goal "${goal.title}".`,
          confidence: 0.7,
        });
      }
    }
    for (const subject of subjects) {
      if (containsWholeWord(projectText, subject.name)) {
        candidates.push({
          sourceType: "project",
          sourceId: project.id,
          targetType: "subject",
          targetId: subject.id,
          reason: `Project "${project.name}" mentions the subject "${subject.name}".`,
          confidence: 0.65,
        });
      }
    }
    for (const interest of interests) {
      if (containsWholeWord(projectText, interest.label)) {
        candidates.push({
          sourceType: "project",
          sourceId: project.id,
          targetType: "interest",
          targetId: interest.id,
          reason: `Project "${project.name}" mentions the interest "${interest.label}".`,
          confidence: 0.6,
        });
      }
    }
  }

  // Document <-> goal/subject/project/interest — only the first slice of the
  // extracted text is scanned (documents can be long; this is a relevance
  // signal, not a full-text requirement) and only for names actually long
  // enough to be a real signal (see MIN_MATCH_LENGTH / containsWholeWord).
  const DOCUMENT_SCAN_CHARS = 4000;
  for (const document of documents) {
    const docText = (document.extractedText ?? "").slice(0, DOCUMENT_SCAN_CHARS);
    if (!docText) continue;
    for (const goal of goals) {
      if (containsWholeWord(docText, goal.title)) {
        candidates.push({
          sourceType: "document",
          sourceId: document.id,
          targetType: "goal",
          targetId: goal.id,
          reason: `Document "${document.fileName}" mentions the goal "${goal.title}".`,
          confidence: 0.6,
        });
      }
    }
    for (const subject of subjects) {
      if (containsWholeWord(docText, subject.name)) {
        candidates.push({
          sourceType: "document",
          sourceId: document.id,
          targetType: "subject",
          targetId: subject.id,
          reason: `Document "${document.fileName}" mentions the subject "${subject.name}".`,
          confidence: 0.6,
        });
      }
    }
    for (const project of projects) {
      if (containsWholeWord(docText, project.name)) {
        candidates.push({
          sourceType: "document",
          sourceId: document.id,
          targetType: "project",
          targetId: project.id,
          reason: `Document "${document.fileName}" mentions the project "${project.name}".`,
          confidence: 0.6,
        });
      }
    }
    for (const interest of interests) {
      if (containsWholeWord(docText, interest.label)) {
        candidates.push({
          sourceType: "document",
          sourceId: document.id,
          targetType: "interest",
          targetId: interest.id,
          reason: `Document "${document.fileName}" mentions the interest "${interest.label}".`,
          confidence: 0.55,
        });
      }
    }
  }

  for (const memory of memories) {
    const memoryText = `${memory.label} ${memory.content}`;
    for (const subject of subjects) {
      if (containsWholeWord(memoryText, subject.name)) {
        candidates.push({
          sourceType: "memory",
          sourceId: memory.id,
          targetType: "subject",
          targetId: subject.id,
          reason: `Memory "${memory.label}" mentions the subject "${subject.name}".`,
          confidence: 0.65,
        });
      }
    }
    for (const goal of goals) {
      if (containsWholeWord(memoryText, goal.title)) {
        candidates.push({
          sourceType: "memory",
          sourceId: memory.id,
          targetType: "goal",
          targetId: goal.id,
          reason: `Memory "${memory.label}" mentions the goal "${goal.title}".`,
          confidence: 0.65,
        });
      }
    }
    for (const interest of interests) {
      if (containsWholeWord(memoryText, interest.label)) {
        candidates.push({
          sourceType: "memory",
          sourceId: memory.id,
          targetType: "interest",
          targetId: interest.id,
          reason: `Memory "${memory.label}" mentions the interest "${interest.label}".`,
          confidence: 0.6,
        });
      }
    }
    for (const project of projects) {
      if (containsWholeWord(memoryText, project.name)) {
        candidates.push({
          sourceType: "memory",
          sourceId: memory.id,
          targetType: "project",
          targetId: project.id,
          reason: `Memory "${memory.label}" mentions the project "${project.name}".`,
          confidence: 0.65,
        });
      }
    }
    for (const document of documents) {
      if (containsWholeWord(memoryText, document.fileName)) {
        candidates.push({
          sourceType: "memory",
          sourceId: memory.id,
          targetType: "document",
          targetId: document.id,
          reason: `Memory "${memory.label}" mentions the document "${document.fileName}".`,
          confidence: 0.6,
        });
      }
    }
  }

  // Decision <-> goal/subject/project — same deterministic word-match rule.
  for (const decision of decisions) {
    const decisionText = `${decision.question} ${decision.prioritiesConsidered ?? ""} ${decision.options}`;
    for (const goal of goals) {
      if (containsWholeWord(decisionText, goal.title)) {
        candidates.push({ sourceType: "decision", sourceId: decision.id, targetType: "goal", targetId: goal.id, reason: `Decision "${decision.question}" mentions the goal "${goal.title}".`, confidence: 0.6 });
      }
    }
    for (const subject of subjects) {
      if (containsWholeWord(decisionText, subject.name)) {
        candidates.push({ sourceType: "decision", sourceId: decision.id, targetType: "subject", targetId: subject.id, reason: `Decision "${decision.question}" mentions the subject "${subject.name}".`, confidence: 0.55 });
      }
    }
    for (const project of projects) {
      if (containsWholeWord(decisionText, project.name)) {
        candidates.push({ sourceType: "decision", sourceId: decision.id, targetType: "project", targetId: project.id, reason: `Decision "${decision.question}" mentions the project "${project.name}".`, confidence: 0.6 });
      }
    }
  }

  // Skill <-> goal/subject/project/interest — same deterministic word-match rule.
  for (const skill of skills) {
    const skillText = `${skill.name} ${skill.category ?? ""} ${skill.targetLevel ?? ""}`;
    for (const goal of goals) {
      if (containsWholeWord(skillText, goal.title)) {
        candidates.push({ sourceType: "skill", sourceId: skill.id, targetType: "goal", targetId: goal.id, reason: `Skill "${skill.name}" relates to the goal "${goal.title}".`, confidence: 0.55 });
      }
    }
    for (const subject of subjects) {
      if (containsWholeWord(skillText, subject.name)) {
        candidates.push({ sourceType: "skill", sourceId: skill.id, targetType: "subject", targetId: subject.id, reason: `Skill "${skill.name}" relates to the subject "${subject.name}".`, confidence: 0.55 });
      }
    }
    for (const project of projects) {
      if (containsWholeWord(skillText, project.name)) {
        candidates.push({ sourceType: "skill", sourceId: skill.id, targetType: "project", targetId: project.id, reason: `Skill "${skill.name}" relates to the project "${project.name}".`, confidence: 0.55 });
      }
    }
    for (const interest of interests) {
      if (containsWholeWord(skillText, interest.label)) {
        candidates.push({ sourceType: "skill", sourceId: skill.id, targetType: "interest", targetId: interest.id, reason: `Skill "${skill.name}" relates to the interest "${interest.label}".`, confidence: 0.5 });
      }
    }
  }

  let created = 0;
  let refreshed = 0;
  for (const c of candidates) {
    const existing = await prisma.intelligenceLink.findUnique({
      where: {
        userId_sourceType_sourceId_targetType_targetId_relation: {
          userId,
          sourceType: c.sourceType,
          sourceId: c.sourceId,
          targetType: c.targetType,
          targetId: c.targetId,
          relation: "mentions",
        },
      },
    });
    if (existing?.status === "rejected" || existing?.source === "user_explicit") continue;
    if (existing) {
      await prisma.intelligenceLink.update({ where: { id: existing.id }, data: { reason: c.reason, confidence: c.confidence } });
      refreshed++;
    } else {
      await prisma.intelligenceLink.create({
        data: {
          userId,
          sourceType: c.sourceType,
          sourceId: c.sourceId,
          targetType: c.targetType,
          targetId: c.targetId,
          relation: "mentions",
          reason: c.reason,
          confidence: c.confidence,
          source: "ai_inferred",
          status: "active",
        },
      });
      created++;
    }
  }

  return { created, refreshed, consideredPairs: candidates.length };
}
