import { prisma } from "@/lib/db";

export const MASTERY_STATUSES = ["not_started", "learning", "practising", "needs_revision", "developing", "mastered"] as const;
export type MasteryStatus = (typeof MASTERY_STATUSES)[number];

export type MasteryNode = {
  subjectId: number;
  subjectName: string;
  chapterId: number;
  chapterName: string;
  topicId: number | null;
  topicName: string | null;
  status: MasteryStatus;
  accuracy: number | null;
  attempts: number;
  testScoreAvg: number | null;
  testScoreCount: number;
  engagementStatus: string; // the chapter/topic's own "pending"/"studying"/"completed"/"revising" field
};

const MIN_ATTEMPTS_FOR_VERDICT = 2;
const WEAK_THRESHOLD = 0.6; // same convention as weakness.ts
const MASTERY_THRESHOLD = 0.85;
const MIN_EVIDENCE_FOR_MASTERY = 3; // repeated evidence required — one lucky attempt never grants "mastered"

/**
 * Classifies real evidence (never a stored/guessed field) into six states:
 * not_started (no engagement, no evidence) -> learning (engaged, no evidence
 * yet) -> practising (some evidence, not enough to call it either way) ->
 * needs_revision (evidence below WEAK_THRESHOLD) / developing (evidence in
 * the middle band) -> mastered (strong, REPEATED evidence only — a single
 * attempt above MASTERY_THRESHOLD is "developing", not "mastered").
 */
function classify(
  accuracy: number | null,
  attempts: number,
  testScoreAvg: number | null,
  testScoreCount: number,
  engagementStatus: string,
): MasteryStatus {
  const evidenceCount = attempts + testScoreCount;
  const hasAnyEvidence = evidenceCount > 0;

  if (!hasAnyEvidence) {
    return engagementStatus === "pending" ? "not_started" : "learning";
  }

  const hasReliableEvidence =
    (attempts >= MIN_ATTEMPTS_FOR_VERDICT && accuracy !== null) || (testScoreCount >= 1 && testScoreAvg !== null);
  if (!hasReliableEvidence) return "practising";

  const bestScore = Math.max(accuracy ?? 0, testScoreAvg ?? 0);
  const isWeak = (attempts >= MIN_ATTEMPTS_FOR_VERDICT && accuracy !== null && accuracy < WEAK_THRESHOLD) || (testScoreCount >= 1 && testScoreAvg !== null && testScoreAvg < WEAK_THRESHOLD);
  if (isWeak) return "needs_revision";

  const hasRepeatedStrongEvidence = evidenceCount >= MIN_EVIDENCE_FOR_MASTERY && bestScore >= MASTERY_THRESHOLD;
  if (hasRepeatedStrongEvidence) return "mastered";

  return "developing";
}

export async function computeTopicMastery(userId: string, subjectId?: number): Promise<MasteryNode[]> {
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

  const nodes: MasteryNode[] = [];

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
          status: classify(accuracy, attempts, chapterTestScoreAvg, chapterScores.length, chapter.status),
          accuracy,
          attempts,
          testScoreAvg: chapterTestScoreAvg,
          testScoreCount: chapterScores.length,
          engagementStatus: chapter.status,
        });
        continue;
      }

      for (const topic of chapter.topics) {
        const topicQuestions = chapter.assessmentQuestions.filter((q) => q.topicId === topic.id);
        const attempts = topicQuestions.length;
        const correct = topicQuestions.filter((q) => q.isCorrect).length;
        const accuracy = attempts > 0 ? correct / attempts : null;
        nodes.push({
          subjectId: subject.id,
          subjectName: subject.name,
          chapterId: chapter.id,
          chapterName: chapter.name,
          topicId: topic.id,
          topicName: topic.name,
          status: classify(accuracy, attempts, chapterTestScoreAvg, chapterScores.length, topic.status),
          accuracy,
          attempts,
          testScoreAvg: chapterTestScoreAvg,
          testScoreCount: chapterScores.length,
          engagementStatus: topic.status,
        });
      }
    }
  }

  return nodes;
}
