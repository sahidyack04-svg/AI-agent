import { prisma } from "@/lib/db";
import { computeWeaknessAnalysis } from "@/lib/weakness";

export type ProgressFilters = {
  subjectId?: number;
  termId?: number;
  from?: Date;
  to?: Date;
  kind?: "diagnostic" | "practice";
  chapterId?: number;
  topicId?: number;
};

function pct(done: number, total: number): number | null {
  return total > 0 ? Math.round((done / total) * 100) : null;
}

/**
 * Pure aggregation over existing models (Assessment/AssessmentQuestion, TestScore,
 * Chapter/Topic status, Term, StudyPlanItem) — no new tables. Syllabus completion is
 * always computed and returned separately from score/accuracy numbers, never merged
 * into one figure. A scores-over-time series is only ever treated as a trend with 2+
 * comparable (same subject, same kind) points — otherwise insufficientData is reported
 * instead of a misleading single-point line.
 */
export async function computeProgress(userId: string, filters: ProgressFilters) {
  const subjects = await prisma.subject.findMany({
    where: { userId, confirmed: true, id: filters.subjectId },
    include: {
      chapters: {
        where: { termId: filters.termId, id: filters.chapterId },
        include: { topics: { where: { id: filters.topicId } }, term: true },
      },
    },
  });

  function chapterTopicStats(chapters: { status: string; topics: { status: string }[] }[]) {
    const totalChapters = chapters.length;
    const completedChapters = chapters.filter((c) => c.status === "completed").length;
    const allTopics = chapters.flatMap((c) => c.topics);
    const totalTopics = allTopics.length;
    const completedTopics = allTopics.filter((t) => t.status === "completed").length;
    const chapterPct = pct(completedChapters, totalChapters);
    const topicPct = pct(completedTopics, totalTopics);
    const syllabusCompletionPct =
      chapterPct !== null && topicPct !== null
        ? Math.round((chapterPct + topicPct) / 2)
        : chapterPct ?? topicPct;
    return { totalChapters, completedChapters, totalTopics, completedTopics, syllabusCompletionPct };
  }

  const assessmentWhere = {
    userId,
    status: "completed" as const,
    subjectId: filters.subjectId,
    kind: filters.kind,
    chapterId: filters.chapterId,
    topicId: filters.topicId,
    completedAt: { gte: filters.from, lte: filters.to },
  };

  const completedAssessments = await prisma.assessment.findMany({
    where: assessmentWhere,
    orderBy: { completedAt: "asc" },
    include: { subject: { select: { id: true, name: true } }, questions: true },
  });

  function avgScore(assessments: typeof completedAssessments): number | null {
    const withScore = assessments.filter((a) => a.scorePercent !== null);
    if (withScore.length === 0) return null;
    return Math.round(withScore.reduce((s, a) => s + (a.scorePercent ?? 0), 0) / withScore.length);
  }

  function practiceAccuracy(assessments: typeof completedAssessments): number | null {
    const practiceQuestions = assessments.filter((a) => a.kind === "practice").flatMap((a) => a.questions.filter((q) => q.answeredAt));
    if (practiceQuestions.length === 0) return null;
    return Math.round((practiceQuestions.filter((q) => q.isCorrect).length / practiceQuestions.length) * 100);
  }

  const overallChapterStats = chapterTopicStats(subjects.flatMap((s) => s.chapters));

  const bySubject = subjects.map((s) => {
    const subjectAssessments = completedAssessments.filter((a) => a.subjectId === s.id);
    return {
      subjectId: s.id,
      subjectName: s.name,
      ...chapterTopicStats(s.chapters),
      assessmentCount: subjectAssessments.length,
      avgScorePercent: avgScore(subjectAssessments),
      practiceAccuracy: practiceAccuracy(subjectAssessments),
    };
  });

  // Group into subject+kind series; only call it a trend with 2+ comparable points.
  const seriesMap = new Map<string, { subjectId: number; subjectName: string; kind: string; points: { date: string; scorePercent: number }[] }>();
  for (const a of completedAssessments) {
    if (a.scorePercent === null || !a.completedAt) continue;
    const key = `${a.subjectId}:${a.kind}`;
    if (!seriesMap.has(key)) seriesMap.set(key, { subjectId: a.subjectId, subjectName: a.subject.name, kind: a.kind, points: [] });
    seriesMap.get(key)!.points.push({ date: a.completedAt.toISOString(), scorePercent: a.scorePercent });
  }
  const scoresOverTime = [...seriesMap.values()].map((s) => ({ ...s, insufficientData: s.points.length < 2 }));

  const weaknessNodes = await computeWeaknessAnalysis(userId, filters.subjectId);
  const scopedNodes = weaknessNodes.filter(
    (n) => (filters.chapterId === undefined || n.chapterId === filters.chapterId) && (filters.topicId === undefined || n.topicId === filters.topicId),
  );
  const weakestTopics = scopedNodes
    .filter((n) => n.status === "weak")
    .sort((a, b) => (a.accuracy ?? a.testScoreAvg ?? 1) - (b.accuracy ?? b.testScoreAvg ?? 1))
    .slice(0, 8);
  const strongestTopics = scopedNodes
    .filter((n) => n.status === "strong")
    .sort((a, b) => (b.accuracy ?? b.testScoreAvg ?? 0) - (a.accuracy ?? a.testScoreAvg ?? 0))
    .slice(0, 8);

  const recentCompletedPlanItems = await prisma.studyPlanItem.findMany({
    where: {
      userId,
      status: "completed",
      subjectId: filters.subjectId,
      completedAt: { gte: filters.from, lte: filters.to },
    },
    orderBy: { completedAt: "desc" },
    take: 10,
    include: { subject: { select: { name: true } }, chapter: { select: { name: true } }, topic: { select: { name: true } } },
  });

  const recentActivity = [
    ...completedAssessments.map((a) => ({
      type: "assessment" as const,
      date: a.completedAt!.toISOString(),
      label: `${a.subject.name} — ${a.kind} assessment`,
      detail: `${a.scorePercent}%`,
    })),
    ...recentCompletedPlanItems.map((p) => ({
      type: "plan_item" as const,
      date: p.completedAt!.toISOString(),
      label: `${p.subject.name} — ${p.topic?.name ?? p.chapter?.name ?? "study session"}`,
      detail: "completed",
    })),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 10);

  const today = new Date();
  const terms = await prisma.term.findMany({
    where: { userId, id: filters.termId, examDate: { gte: today } },
    orderBy: { examDate: "asc" },
    include: { chapters: { where: { subjectId: filters.subjectId }, include: { topics: true } } },
  });
  const upcomingExams = terms.map((t) => ({
    termId: t.id,
    termName: t.name,
    examDate: t.examDate!.toISOString(),
    ...chapterTopicStats(t.chapters),
  }));

  return {
    overall: {
      ...overallChapterStats,
      avgScorePercent: avgScore(completedAssessments),
      practiceAccuracy: practiceAccuracy(completedAssessments),
    },
    bySubject,
    scoresOverTime,
    strongestTopics,
    weakestTopics,
    recentActivity,
    upcomingExams,
  };
}
