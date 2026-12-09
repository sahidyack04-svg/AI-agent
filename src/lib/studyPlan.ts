import { prisma } from "@/lib/db";
import { computeWeaknessAnalysis, type WeaknessNode } from "@/lib/weakness";

const EXAM_PROXIMITY_DAYS = 30;
const ITEMS_PER_DAY = 3;
const DEFAULT_TOPIC_MINUTES = 30;
const DEFAULT_CHAPTER_MINUTES = 45;

type Candidate = {
  subjectId: number;
  chapterId: number;
  topicId: number | null;
  learningObjective: string | null;
  estimatedMinutes: number;
  priority: "high" | "medium";
  recommendedActivity: string;
};

function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

function activityFor(node: WeaknessNode | undefined, examDaysAway: number | null): string {
  if (examDaysAway !== null && examDaysAway >= 0) {
    return `Exam in ${examDaysAway} day${examDaysAway === 1 ? "" : "s"} — timed revision pass.`;
  }
  if (node?.status === "weak") {
    if (node.attempts >= 2 && node.accuracy !== null) {
      return `Weak topic (${Math.round(node.accuracy * 100)}% on ${node.attempts} practice question${node.attempts === 1 ? "" : "s"}) — review notes, then retry a practice set.`;
    }
    if (node.testScoreCount > 0 && node.testScoreAvg !== null) {
      return `Weak topic (${Math.round(node.testScoreAvg * 100)}% average on ${node.testScoreCount} recorded test${node.testScoreCount === 1 ? "" : "s"}) — review and revise.`;
    }
    return "Weak topic — review notes, then retry a practice set.";
  }
  if (!node || node.status === "insufficient_data") {
    return "Not yet assessed — read through the syllabus notes and take a short diagnostic.";
  }
  return "Continue studying — review notes and practice questions.";
}

/**
 * Rule-based (not LLM-based) study plan generation — a deliberate reliability choice.
 * Priority and scheduling come entirely from real saved data: weakness evidence
 * (computeWeaknessAnalysis) and term exam dates. Completed chapters/topics are never
 * assigned busywork. Only the activity phrasing is templated, not model-authored.
 */
export async function generateStudyPlan(
  userId: string,
  rangeDays: number,
  link?: { goalId?: number; milestoneId?: number },
): Promise<{ created: number }> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const windowEnd = new Date(today);
  windowEnd.setDate(windowEnd.getDate() + rangeDays);

  const weaknessNodes = await computeWeaknessAnalysis(userId);
  const weaknessByTopic = new Map(weaknessNodes.filter((n) => n.topicId !== null).map((n) => [n.topicId as number, n]));
  const weaknessByChapter = new Map(weaknessNodes.filter((n) => n.topicId === null).map((n) => [n.chapterId, n]));

  const upcomingExamTerms = await prisma.term.findMany({
    where: { userId, examDate: { not: null, gte: today } },
  });
  const examDaysByTermId = new Map(
    upcomingExamTerms
      .filter((t) => daysBetween(today, t.examDate!) <= EXAM_PROXIMITY_DAYS)
      .map((t) => [t.id, daysBetween(today, t.examDate!)]),
  );

  const subjects = await prisma.subject.findMany({
    where: { userId, confirmed: true },
    include: { chapters: { include: { topics: true }, orderBy: { order: "asc" } } },
  });

  // Manually-edited pending items are protected from deletion below (wherever they've been
  // moved to) — exclude their chapter/topic from fresh candidates too, or regenerating would
  // just create a duplicate alongside the one the student already customized.
  const manuallyEditedPending = await prisma.studyPlanItem.findMany({
    where: { userId, status: "pending", manuallyEdited: true },
    select: { chapterId: true, topicId: true },
  });
  const manuallyEditedKeys = new Set(manuallyEditedPending.map((p) => `${p.chapterId}:${p.topicId ?? "c"}`));

  const candidates: Candidate[] = [];

  for (const subject of subjects) {
    for (const chapter of subject.chapters) {
      if (chapter.status === "completed" && chapter.topics.every((t) => t.status === "completed")) continue;

      const examDaysAway = chapter.termId !== null ? (examDaysByTermId.get(chapter.termId) ?? null) : null;

      if (chapter.topics.length === 0) {
        if (chapter.status === "completed") continue;
        if (manuallyEditedKeys.has(`${chapter.id}:c`)) continue;
        const node = weaknessByChapter.get(chapter.id);
        const priority: Candidate["priority"] = node?.status === "weak" || examDaysAway !== null ? "high" : "medium";
        candidates.push({
          subjectId: subject.id,
          chapterId: chapter.id,
          topicId: null,
          learningObjective: chapter.learningObjective,
          estimatedMinutes: chapter.estimatedStudyMinutes ?? DEFAULT_CHAPTER_MINUTES,
          priority,
          recommendedActivity: activityFor(node, examDaysAway),
        });
        continue;
      }

      for (const topic of chapter.topics) {
        if (topic.status === "completed") continue;
        if (manuallyEditedKeys.has(`${chapter.id}:${topic.id}`)) continue;
        const node = weaknessByTopic.get(topic.id);
        const priority: Candidate["priority"] = node?.status === "weak" || examDaysAway !== null ? "high" : "medium";
        candidates.push({
          subjectId: subject.id,
          chapterId: chapter.id,
          topicId: topic.id,
          learningObjective: topic.learningObjective,
          estimatedMinutes: chapter.estimatedStudyMinutes ?? DEFAULT_TOPIC_MINUTES,
          priority,
          recommendedActivity: activityFor(node, examDaysAway),
        });
      }
    }
  }

  candidates.sort((a, b) => (a.priority === b.priority ? 0 : a.priority === "high" ? -1 : 1));

  const capped = candidates.slice(0, rangeDays * ITEMS_PER_DAY);

  // Regenerating only replaces still-pending, never-manually-touched items in this window —
  // completed/skipped history and anything the student rescheduled/edited survive untouched.
  await prisma.studyPlanItem.deleteMany({
    where: { userId, status: "pending", manuallyEdited: false, scheduledDate: { gte: today, lt: windowEnd } },
  });

  if (capped.length === 0) return { created: 0 };

  // Bridges the revision engine into a Phase 2 Goal/Milestone when the
  // caller asks for one — only if it's real and actually owned by this
  // user, never trusting an id blindly. Goal/Milestone completion %
  // (src/lib/goals.ts) already counts these linked items alongside tasks.
  let goalId: number | undefined;
  let milestoneId: number | undefined;
  if (link?.milestoneId) {
    const milestone = await prisma.milestone.findFirst({ where: { id: link.milestoneId, userId } });
    if (milestone) {
      milestoneId = milestone.id;
      goalId = milestone.goalId;
    }
  } else if (link?.goalId) {
    const goal = await prisma.goal.findFirst({ where: { id: link.goalId, userId } });
    if (goal) goalId = goal.id;
  }

  await prisma.studyPlanItem.createMany({
    data: capped.map((c, i) => {
      const dayIndex = Math.floor(i / ITEMS_PER_DAY);
      const scheduledDate = new Date(today);
      scheduledDate.setDate(scheduledDate.getDate() + dayIndex);
      return {
        userId,
        subjectId: c.subjectId,
        chapterId: c.chapterId,
        topicId: c.topicId,
        learningObjective: c.learningObjective,
        recommendedActivity: c.recommendedActivity,
        estimatedMinutes: c.estimatedMinutes,
        priority: c.priority,
        scheduledDate,
        goalId,
        milestoneId,
      };
    }),
  });

  return { created: capped.length };
}
