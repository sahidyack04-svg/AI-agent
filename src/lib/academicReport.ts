import { prisma } from "@/lib/db";
import { computeWeaknessAnalysis } from "@/lib/weakness";
import { computeTopicMastery } from "@/lib/mastery";
import { computeStudyRecommendations } from "@/lib/studyRecommendation";
import { recommendRevisionFromMistakes } from "@/lib/mistakes";

export type AcademicReportPeriod = "week" | "month";

export type AcademicReport = {
  period: AcademicReportPeriod;
  rangeStart: string;
  rangeEnd: string;
  studyActivity: { sessionCount: number; totalMinutes: number };
  completedPractice: { count: number; avgScorePercent: number | null };
  subjectPerformance: { subjectId: number; subjectName: string; assessmentCount: number; avgScorePercent: number | null }[];
  mistakes: { made: number; resolved: number; stillUnresolved: number };
  weakTopics: { subjectName: string; chapterName: string; topicName: string | null }[];
  masteredTopics: { subjectName: string; chapterName: string; topicName: string | null }[];
  revisionActivity: { itemsCompleted: number; itemsTotal: number };
  improvement: { thisPeriodAvgScorePercent: number | null; previousPeriodAvgScorePercent: number | null; changePct: number | null };
  recommendedNextSteps: { reason: string }[];
};

function rangeFor(period: AcademicReportPeriod, now: Date): { start: Date; end: Date; previousStart: Date; previousEnd: Date } {
  const end = new Date(now);
  const days = period === "week" ? 7 : 30;
  const start = new Date(end.getTime() - days * 86_400_000);
  const previousEnd = start;
  const previousStart = new Date(start.getTime() - days * 86_400_000);
  return { start, end, previousStart, previousEnd };
}

/**
 * Every field here is a real aggregate over the user's own saved rows for the
 * requested window — nothing is estimated or carried over from a different
 * period. A period with zero matching rows reports null/0 rather than a
 * fabricated percentage, matching the "missing data vs zero progress"
 * convention used throughout the rest of the app (see weeklyProgress.ts).
 */
export async function computeAcademicReport(userId: string, period: AcademicReportPeriod, now: Date = new Date()): Promise<AcademicReport> {
  const { start, end, previousStart, previousEnd } = rangeFor(period, now);

  const [studyLogs, completedAssessments, previousCompletedAssessments, mistakesMade, mistakesResolved, mistakesStillUnresolved, revisionItems] =
    await Promise.all([
      prisma.studyLog.findMany({ where: { userId, date: { gte: start, lte: end } }, select: { minutes: true } }),
      prisma.assessment.findMany({
        where: { userId, status: "completed", completedAt: { gte: start, lte: end } },
        select: { scorePercent: true, subjectId: true, subject: { select: { name: true } } },
      }),
      prisma.assessment.findMany({
        where: { userId, status: "completed", completedAt: { gte: previousStart, lte: previousEnd } },
        select: { scorePercent: true },
      }),
      prisma.mistake.count({ where: { userId, createdAt: { gte: start, lte: end } } }),
      prisma.mistake.count({ where: { userId, resolvedAt: { gte: start, lte: end } } }),
      prisma.mistake.count({ where: { userId, reviewStatus: "unresolved" } }),
      prisma.studyPlanItem.findMany({ where: { userId, scheduledDate: { gte: start, lte: end } }, select: { status: true } }),
    ]);

  const studyActivity = {
    sessionCount: studyLogs.length,
    totalMinutes: studyLogs.reduce((sum, l) => sum + (l.minutes ?? 0), 0),
  };

  const withScore = completedAssessments.filter((a) => a.scorePercent !== null);
  const completedPractice = {
    count: completedAssessments.length,
    avgScorePercent: withScore.length ? Math.round(withScore.reduce((s, a) => s + (a.scorePercent ?? 0), 0) / withScore.length) : null,
  };

  const bySubject = new Map<number, { subjectId: number; subjectName: string; assessmentCount: number; scores: number[] }>();
  for (const a of completedAssessments) {
    const entry = bySubject.get(a.subjectId) ?? { subjectId: a.subjectId, subjectName: a.subject.name, assessmentCount: 0, scores: [] };
    entry.assessmentCount += 1;
    if (a.scorePercent !== null) entry.scores.push(a.scorePercent);
    bySubject.set(a.subjectId, entry);
  }
  const subjectPerformance = [...bySubject.values()].map((s) => ({
    subjectId: s.subjectId,
    subjectName: s.subjectName,
    assessmentCount: s.assessmentCount,
    avgScorePercent: s.scores.length ? Math.round(s.scores.reduce((sum, v) => sum + v, 0) / s.scores.length) : null,
  }));

  const weaknessNodes = await computeWeaknessAnalysis(userId);
  const weakTopics = weaknessNodes
    .filter((n) => n.status === "weak")
    .slice(0, 10)
    .map((n) => ({ subjectName: n.subjectName, chapterName: n.chapterName, topicName: n.topicName }));

  const masteryNodes = await computeTopicMastery(userId);
  const masteredTopics = masteryNodes
    .filter((n) => n.status === "mastered")
    .slice(0, 10)
    .map((n) => ({ subjectName: n.subjectName, chapterName: n.chapterName, topicName: n.topicName }));

  const revisionActivity = {
    itemsCompleted: revisionItems.filter((i) => i.status === "completed").length,
    itemsTotal: revisionItems.length,
  };

  const previousWithScore = previousCompletedAssessments.filter((a) => a.scorePercent !== null);
  const previousAvg = previousWithScore.length
    ? Math.round(previousWithScore.reduce((s, a) => s + (a.scorePercent ?? 0), 0) / previousWithScore.length)
    : null;
  const improvement = {
    thisPeriodAvgScorePercent: completedPractice.avgScorePercent,
    previousPeriodAvgScorePercent: previousAvg,
    changePct:
      completedPractice.avgScorePercent !== null && previousAvg !== null ? completedPractice.avgScorePercent - previousAvg : null,
  };

  const [studyRecs, mistakeRecs] = await Promise.all([
    computeStudyRecommendations(userId, 3),
    recommendRevisionFromMistakes(userId, 3),
  ]);
  const recommendedNextSteps = [
    ...studyRecs.map((r) => ({ reason: r.reason })),
    ...mistakeRecs.map((r) => ({ reason: `${r.subjectName}${r.topicName ? ` — ${r.topicName}` : ""}: ${r.reason}` })),
  ].slice(0, 5);

  return {
    period,
    rangeStart: start.toISOString(),
    rangeEnd: end.toISOString(),
    studyActivity,
    completedPractice,
    subjectPerformance,
    mistakes: { made: mistakesMade, resolved: mistakesResolved, stillUnresolved: mistakesStillUnresolved },
    weakTopics,
    masteredTopics,
    revisionActivity,
    improvement,
    recommendedNextSteps,
  };
}
