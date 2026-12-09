import { prisma } from "@/lib/db";
import { computeWeaknessAnalysis, type WeaknessNode } from "@/lib/weakness";

export type StudyRecommendation = {
  subjectName: string;
  chapterName: string;
  topicName: string | null;
  reason: string;
  urgency: "urgent" | "suggested";
  daysUntilExam: number | null;
};

const URGENT_WINDOW_DAYS = 14;

/**
 * Pure classification — given one weak topic/chapter and however many days
 * until that subject's nearest upcoming exam (null if none scheduled),
 * decides urgency and writes the reason as a plain sentence from the real
 * inputs. No AI call, no invented numbers: every value here came from
 * computeWeaknessAnalysis (real assessment/test evidence) or a real Term
 * exam date. Exported separately so the decision rule is unit-testable
 * without a database.
 */
export function classifyRecommendation(node: WeaknessNode, daysUntilExam: number | null): StudyRecommendation {
  const evidenceBits: string[] = [];
  if (node.attempts > 0 && node.accuracy !== null) evidenceBits.push(`${Math.round(node.accuracy * 100)}% accuracy over ${node.attempts} practice question(s)`);
  if (node.testScoreCount > 0 && node.testScoreAvg !== null) evidenceBits.push(`${Math.round(node.testScoreAvg * 100)}% average on ${node.testScoreCount} recorded test score(s)`);
  const evidence = evidenceBits.length ? evidenceBits.join(" and ") : "below-threshold results";

  if (daysUntilExam !== null && daysUntilExam <= URGENT_WINDOW_DAYS) {
    return {
      subjectName: node.subjectName,
      chapterName: node.chapterName,
      topicName: node.topicName,
      reason: `${node.subjectName}'s exam is in ${daysUntilExam} day${daysUntilExam === 1 ? "" : "s"} and this is flagged weak (${evidence}).`,
      urgency: "urgent",
      daysUntilExam,
    };
  }

  return {
    subjectName: node.subjectName,
    chapterName: node.chapterName,
    topicName: node.topicName,
    reason: `Flagged weak from your actual results (${evidence}).`,
    urgency: "suggested",
    daysUntilExam,
  };
}

/**
 * Real recommendations only. Priority order:
 * 1. Weak topics/chapters (real assessment/test evidence), ranked by nearest
 *    upcoming exam first, then by weakest accuracy/score.
 * 2. If there are no weak topics at all (not "no data" — genuinely none
 *    flagged), fall back to the subject(s) with the lowest real syllabus
 *    completion percentage, clearly labeled as a general (not urgent)
 *    improvement suggestion.
 * 3. If there's no academic data at all, returns [] — the caller shows an
 *    honest empty state, never a fabricated suggestion.
 */
export async function computeStudyRecommendations(userId: string, limit = 3): Promise<StudyRecommendation[]> {
  const weakness = await computeWeaknessAnalysis(userId);
  const weak = weakness.filter((n) => n.status === "weak");

  const today = new Date();
  const upcomingTerms = await prisma.term.findMany({ where: { userId, examDate: { gte: today } }, orderBy: { examDate: "asc" } });
  const nearestExamBySubject = new Map<string, number>();
  for (const term of upcomingTerms) {
    if (!term.examDate) continue;
    const days = Math.ceil((term.examDate.getTime() - today.getTime()) / 86_400_000);
    // Terms aren't directly subject-scoped in this schema, so this applies to
    // all subjects uniformly (a school-wide exam date) rather than guessing
    // a subject link that isn't actually recorded.
    for (const subjectName of new Set(weak.map((n) => n.subjectName))) {
      const existing = nearestExamBySubject.get(subjectName);
      if (existing === undefined || days < existing) nearestExamBySubject.set(subjectName, days);
    }
  }

  if (weak.length > 0) {
    const recommendations = weak
      .map((node) => classifyRecommendation(node, nearestExamBySubject.get(node.subjectName) ?? null))
      .sort((a, b) => {
        const aDays = a.daysUntilExam ?? Infinity;
        const bDays = b.daysUntilExam ?? Infinity;
        if (aDays !== bDays) return aDays - bDays;
        return a.urgency === b.urgency ? 0 : a.urgency === "urgent" ? -1 : 1;
      });
    return recommendations.slice(0, limit);
  }

  // No weak topics flagged — suggest the least-complete subject(s) instead,
  // but only among subjects that actually have chapters recorded.
  const subjects = await prisma.subject.findMany({
    where: { userId, confirmed: true },
    include: { chapters: { select: { status: true } } },
  });
  const withChapters = subjects.filter((s) => s.chapters.length > 0);
  if (withChapters.length === 0) return [];

  const ranked = withChapters
    .map((s) => ({
      name: s.name,
      pct: Math.round((s.chapters.filter((c) => c.status === "completed").length / s.chapters.length) * 100),
    }))
    .sort((a, b) => a.pct - b.pct)
    .slice(0, limit);

  return ranked.map((s) => ({
    subjectName: s.name,
    chapterName: "",
    topicName: null,
    reason: `Lowest syllabus completion among your subjects (${s.pct}%) — no weak topics flagged yet, so this is a general suggestion, not urgent.`,
    urgency: "suggested" as const,
    daysUntilExam: null,
  }));
}
