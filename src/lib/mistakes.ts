import { prisma } from "@/lib/db";

export const MISTAKE_CATEGORIES = [
  "conceptual",
  "calculation",
  "formula",
  "missing_keywords",
  "misreading",
  "incomplete",
  "unit_error",
  "other",
] as const;
export type MistakeCategory = (typeof MISTAKE_CATEGORIES)[number];

export function normalizeMistakeCategory(value: unknown): MistakeCategory {
  return MISTAKE_CATEGORIES.includes(value as MistakeCategory) ? (value as MistakeCategory) : "other";
}

/**
 * Records a verified mistake for a wrongly-answered question — called from
 * the real marking path (/api/assessments/[id] PATCH) only after the answer
 * was actually marked incorrect, never speculatively. `questionId` is
 * @unique on Mistake, so re-marking the same question (e.g. a retry attempt)
 * UPDATES the existing record instead of creating a duplicate — "avoid
 * saving duplicate mistakes unnecessarily." `occurrences` increments on every
 * re-wrong attempt (even across a resolve-then-reopen cycle) so a genuinely
 * repeated mistake is visibly different from a first-time one.
 */
export async function recordMistake(
  userId: string,
  input: {
    questionId: number;
    subjectId: number;
    topicId: number | null;
    studentAnswer: string;
    expectedAnswer: string | null;
    category: MistakeCategory;
    explanation?: string | null;
  },
) {
  const existing = await prisma.mistake.findUnique({ where: { questionId: input.questionId } });
  return prisma.mistake.upsert({
    where: { questionId: input.questionId },
    create: {
      userId,
      questionId: input.questionId,
      subjectId: input.subjectId,
      topicId: input.topicId,
      studentAnswer: input.studentAnswer,
      expectedAnswer: input.expectedAnswer,
      category: input.category,
      explanation: input.explanation ?? null,
      reviewStatus: "unresolved",
      occurrences: 1,
    },
    update: {
      studentAnswer: input.studentAnswer,
      expectedAnswer: input.expectedAnswer,
      category: input.category,
      explanation: input.explanation ?? null,
      // A fresh wrong attempt reopens a previously-resolved mistake — it
      // clearly wasn't actually fixed. Reviewed status is left alone: the
      // student may already know about it, this is a new data point, not a
      // new discovery.
      reviewStatus: "unresolved",
      resolvedAt: null,
      occurrences: (existing?.occurrences ?? 0) + 1,
    },
  });
}

/** Marking a question correct on retry resolves any existing mistake record for it. */
export async function resolveMistakeForQuestion(userId: string, questionId: number) {
  await prisma.mistake.updateMany({
    where: { userId, questionId, reviewStatus: "unresolved" },
    data: { reviewStatus: "resolved", resolvedAt: new Date() },
  });
}

export async function getMistakes(userId: string, opts: { subjectId?: number; status?: "unresolved" | "resolved" }) {
  return prisma.mistake.findMany({
    where: {
      userId,
      subjectId: opts.subjectId,
      reviewStatus: opts.status,
    },
    include: {
      subject: { select: { name: true } },
      topic: { select: { name: true } },
      question: { select: { id: true, prompt: true, type: true, assessmentId: true, correctAnswer: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getMistakeById(userId: string, id: number) {
  return prisma.mistake.findFirst({
    where: { id, userId },
    include: {
      subject: { select: { name: true } },
      topic: { select: { name: true } },
      question: { select: { id: true, prompt: true, type: true, assessmentId: true, correctAnswer: true } },
    },
  });
}

/** Student-editable notes — distinct from the AI-generated `explanation`, which is never user-edited. */
export async function updateMistakeNotes(userId: string, id: number, notes: string | null) {
  const existing = await prisma.mistake.findFirst({ where: { id, userId } });
  if (!existing) return null;
  return prisma.mistake.update({ where: { id }, data: { notes } });
}

/** "I've looked at this" — independent of reviewStatus, which only reflects real correct-retry evidence. */
export async function setMistakeReviewed(userId: string, id: number, reviewed: boolean) {
  const existing = await prisma.mistake.findFirst({ where: { id, userId } });
  if (!existing) return null;
  return prisma.mistake.update({ where: { id }, data: { reviewed } });
}

/** Manual resolve/reopen — separate from the automatic correct-retry path, for when a student is confident without retaking the exact question. */
export async function setMistakeReviewStatus(userId: string, id: number, status: "unresolved" | "resolved") {
  const existing = await prisma.mistake.findFirst({ where: { id, userId } });
  if (!existing) return null;
  return prisma.mistake.update({
    where: { id },
    data: { reviewStatus: status, resolvedAt: status === "resolved" ? new Date() : null },
  });
}

export async function deleteMistake(userId: string, id: number) {
  const existing = await prisma.mistake.findFirst({ where: { id, userId } });
  if (!existing) return false;
  await prisma.mistake.delete({ where: { id } });
  return true;
}

export type RevisionRecommendation = {
  subjectId: number;
  subjectName: string;
  topicId: number | null;
  topicName: string | null;
  unresolvedCount: number;
  maxOccurrences: number;
  reason: string;
};

/**
 * Groups unresolved mistakes by subject/topic and ranks by real severity —
 * more unresolved mistakes and more repeated occurrences first. Never
 * invents a recommendation: a subject/topic with zero unresolved mistakes
 * never appears here.
 */
export async function recommendRevisionFromMistakes(userId: string, limit = 5): Promise<RevisionRecommendation[]> {
  const unresolved = await prisma.mistake.findMany({
    where: { userId, reviewStatus: "unresolved" },
    include: { subject: { select: { name: true } }, topic: { select: { name: true } } },
  });

  const grouped = new Map<string, RevisionRecommendation>();
  for (const m of unresolved) {
    const key = `${m.subjectId}:${m.topicId ?? "none"}`;
    const current = grouped.get(key);
    if (current) {
      current.unresolvedCount += 1;
      current.maxOccurrences = Math.max(current.maxOccurrences, m.occurrences);
    } else {
      grouped.set(key, {
        subjectId: m.subjectId,
        subjectName: m.subject.name,
        topicId: m.topicId,
        topicName: m.topic?.name ?? null,
        unresolvedCount: 1,
        maxOccurrences: m.occurrences,
        reason: "",
      });
    }
  }

  const ranked = [...grouped.values()].sort((a, b) => b.maxOccurrences - a.maxOccurrences || b.unresolvedCount - a.unresolvedCount);

  return ranked.slice(0, limit).map((r) => ({
    ...r,
    reason:
      r.maxOccurrences > 1
        ? `Got this wrong ${r.maxOccurrences} times — a question here has been answered incorrectly more than once.`
        : `${r.unresolvedCount} unresolved mistake${r.unresolvedCount === 1 ? "" : "s"} here, not yet corrected.`,
  }));
}
