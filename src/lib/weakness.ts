import { prisma } from "@/lib/db";

export type WeaknessStatus = "weak" | "strong" | "insufficient_data";

export type WeaknessNode = {
  subjectId: number;
  subjectName: string;
  chapterId: number;
  chapterName: string;
  topicId: number | null;
  topicName: string | null;
  status: WeaknessStatus;
  accuracy: number | null; // from AssessmentQuestion attempts, 0-1
  attempts: number;
  testScoreAvg: number | null; // from TestScore, 0-1
  testScoreCount: number;
};

const MIN_ATTEMPTS = 2;
const WEAK_THRESHOLD = 0.6; // same convention as StudyProgressPanel's weakChapters()

function statusFrom(accuracy: number | null, attempts: number, testScoreAvg: number | null, testScoreCount: number): WeaknessStatus {
  const hasAssessmentEvidence = attempts >= MIN_ATTEMPTS && accuracy !== null;
  const hasScoreEvidence = testScoreCount >= 1 && testScoreAvg !== null;
  if (!hasAssessmentEvidence && !hasScoreEvidence) return "insufficient_data";

  const isWeak = (hasAssessmentEvidence && accuracy! < WEAK_THRESHOLD) || (hasScoreEvidence && testScoreAvg! < WEAK_THRESHOLD);
  return isWeak ? "weak" : "strong";
}

/**
 * Computes weakness analysis live from Assessment + TestScore evidence — never stored,
 * never guessed. A topic/chapter only gets "weak" or "strong" once there's enough
 * evidence; otherwise it's explicitly "insufficient_data".
 */
export async function computeWeaknessAnalysis(userId: string, subjectId?: number): Promise<WeaknessNode[]> {
  const subjects = await prisma.subject.findMany({
    where: subjectId ? { id: subjectId, userId } : { userId },
    include: {
      chapters: {
        include: {
          topics: true,
          scores: true,
          assessmentQuestions: { where: { answeredAt: { not: null } } },
        },
      },
    },
  });

  const nodes: WeaknessNode[] = [];

  for (const subject of subjects) {
    for (const chapter of subject.chapters) {
      const chapterScores = chapter.scores.filter((s) => s.maxScore > 0);
      const chapterTestScoreAvg = chapterScores.length
        ? chapterScores.reduce((sum, s) => sum + s.score / s.maxScore, 0) / chapterScores.length
        : null;

      const topicIds = new Set(chapter.topics.map((t) => t.id));
      const chapterLevelQuestions = chapter.assessmentQuestions.filter((q) => !q.topicId || !topicIds.has(q.topicId));

      if (chapter.topics.length === 0) {
        const attempts = chapterLevelQuestions.length;
        const correct = chapterLevelQuestions.filter((q) => q.isCorrect).length;
        const accuracy = attempts > 0 ? correct / attempts : null;
        nodes.push({
          subjectId: subject.id,
          subjectName: subject.name,
          chapterId: chapter.id,
          chapterName: chapter.name,
          topicId: null,
          topicName: null,
          status: statusFrom(accuracy, attempts, chapterTestScoreAvg, chapterScores.length),
          accuracy,
          attempts,
          testScoreAvg: chapterTestScoreAvg,
          testScoreCount: chapterScores.length,
        });
        continue;
      }

      for (const topic of chapter.topics) {
        const topicQuestions = chapter.assessmentQuestions.filter((q) => q.topicId === topic.id);
        const attempts = topicQuestions.length;
        const correct = topicQuestions.filter((q) => q.isCorrect).length;
        const accuracy = attempts > 0 ? correct / attempts : null;
        // A topic inherits its chapter's TestScore evidence (results aren't usually recorded per-topic).
        nodes.push({
          subjectId: subject.id,
          subjectName: subject.name,
          chapterId: chapter.id,
          chapterName: chapter.name,
          topicId: topic.id,
          topicName: topic.name,
          status: statusFrom(accuracy, attempts, chapterTestScoreAvg, chapterScores.length),
          accuracy,
          attempts,
          testScoreAvg: chapterTestScoreAvg,
          testScoreCount: chapterScores.length,
        });
      }
    }
  }

  return nodes;
}
