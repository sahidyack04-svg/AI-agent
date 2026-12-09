import { prisma } from "@/lib/db";
import { computeWeaknessAnalysis } from "@/lib/weakness";
import { computeStudyRecommendations } from "@/lib/studyRecommendation";
import { computeTopicMastery } from "@/lib/mastery";
import { recommendRevisionFromMistakes } from "@/lib/mistakes";

/**
 * Builds a compact text block summarizing the student's real academic profile for
 * injection into the chat system prompt — only called when the message looks
 * academic (see the keyword gate in src/app/api/chat/route.ts), so unrelated small
 * talk doesn't pay for it. Only ever reflects what's actually saved; never invents.
 */
export async function buildAcademicContextBlock(userId: string): Promise<string> {
  const settings = await prisma.settings.findUnique({ where: { userId } });
  const subjects = await prisma.subject.findMany({
    where: { userId, confirmed: true },
    orderBy: { name: "asc" },
    include: { chapters: { select: { status: true } } },
  });

  if (!settings?.academicOnboarded && subjects.length === 0) return "";

  const lines: string[] = ["The student's real academic profile (use this, don't give generic advice if it's relevant):"];

  const profileBits = [settings?.grade, settings?.curriculum, settings?.examSystem, settings?.academicYear].filter(Boolean);
  if (profileBits.length) lines.push(`- Studying: ${profileBits.join(", ")}`);
  if (settings?.targetExam) lines.push(`- Preparing for: ${settings.targetExam}`);

  if (subjects.length) {
    const subjectBits = subjects.map((s) => {
      const tags = [s.difficulty, s.priorityToImprove ? "priority to improve" : null].filter(Boolean);
      return tags.length ? `${s.name} (${tags.join(", ")})` : s.name;
    });
    lines.push(`- Subjects: ${subjectBits.join(", ")}`);

    const totalChapters = subjects.reduce((n, s) => n + s.chapters.length, 0);
    if (totalChapters > 0) {
      const completedChapters = subjects.reduce((n, s) => n + s.chapters.filter((c) => c.status === "completed").length, 0);
      const overallPct = Math.round((completedChapters / totalChapters) * 100);
      lines.push(`- Overall syllabus completion: ${overallPct}% (${completedChapters} of ${totalChapters} chapters marked completed).`);
      const perSubject = subjects
        .filter((s) => s.chapters.length > 0)
        .map((s) => {
          const done = s.chapters.filter((c) => c.status === "completed").length;
          return `${s.name} ${Math.round((done / s.chapters.length) * 100)}%`;
        });
      lines.push(`- Per-subject completion: ${perSubject.join(", ")}.`);
    } else {
      lines.push("- No chapters saved yet, so syllabus completion can't be calculated — don't guess a percentage.");
    }
  }

  const weakness = await computeWeaknessAnalysis(userId);
  const weak = weakness.filter((n) => n.status === "weak");
  if (weak.length) {
    const weakBits = weak
      .slice(0, 8)
      .map((n) => `${n.subjectName} — ${n.chapterName}${n.topicName ? ` (${n.topicName})` : ""}`);
    lines.push(`- Weak topics, from actual assessment/test evidence: ${weakBits.join("; ")}`);
  } else {
    lines.push("- No weak topics identified yet (not enough assessment or test data) — don't claim to know of any.");
  }

  const mastery = await computeTopicMastery(userId);
  const masteredNodes = mastery.filter((n) => n.status === "mastered");
  const revisionNodes = mastery.filter((n) => n.status === "needs_revision");
  if (masteredNodes.length || revisionNodes.length) {
    if (masteredNodes.length) {
      const bits = masteredNodes.slice(0, 8).map((n) => `${n.subjectName} — ${n.chapterName}${n.topicName ? ` (${n.topicName})` : ""}`);
      lines.push(`- Demonstrated mastery, from repeated real evidence: ${bits.join("; ")}`);
    }
    if (revisionNodes.length) {
      const bits = revisionNodes.slice(0, 8).map((n) => `${n.subjectName} — ${n.chapterName}${n.topicName ? ` (${n.topicName})` : ""}`);
      lines.push(`- Needs revision, from real evidence (below passing accuracy): ${bits.join("; ")}`);
    }
  }

  const mistakeRevisions = await recommendRevisionFromMistakes(userId, 5);
  if (mistakeRevisions.length) {
    const bits = mistakeRevisions.map((r) => `${r.subjectName}${r.topicName ? ` (${r.topicName})` : ""}: ${r.reason}`);
    lines.push(`- Recurring mistake patterns to address: ${bits.join(" | ")}`);
  }

  const recommendations = await computeStudyRecommendations(userId, 2);
  if (recommendations.length) {
    const recBits = recommendations.map(
      (r) => `${r.subjectName}${r.chapterName ? ` — ${r.chapterName}` : ""}${r.topicName ? ` (${r.topicName})` : ""}: ${r.reason}`,
    );
    lines.push(`- Recommended next study focus: ${recBits.join(" | ")}`);
  }

  const today = new Date();
  const upcomingTerms = await prisma.term.findMany({ where: { userId, examDate: { gte: today } }, orderBy: { examDate: "asc" }, take: 3 });
  if (upcomingTerms.length) {
    const examBits = upcomingTerms.map((t) => `${t.name} on ${t.examDate!.toDateString()}`);
    lines.push(`- Upcoming exam dates: ${examBits.join("; ")}`);
  }

  const completedAssessments = await prisma.assessment.findMany({ where: { userId, status: "completed" }, select: { scorePercent: true } });
  if (completedAssessments.length) {
    const avg = Math.round(completedAssessments.reduce((s, a) => s + (a.scorePercent ?? 0), 0) / completedAssessments.length);
    lines.push(`- Practice history: ${completedAssessments.length} assessment(s) completed, ${avg}% average score.`);
  } else {
    lines.push("- No diagnostic or practice assessments completed yet.");
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);
  const priorityRank: Record<string, number> = { high: 0, medium: 1, low: 2 };
  const allTodayItems = await prisma.studyPlanItem.findMany({
    where: { userId, status: "pending", scheduledDate: { gte: todayStart, lt: todayEnd } },
    include: { subject: { select: { name: true } }, chapter: { select: { name: true } }, topic: { select: { name: true } } },
  });
  const planItems = allTodayItems.sort((a, b) => (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9)).slice(0, 3);
  if (planItems.length) {
    const planBits = planItems.map((p) => `${p.subject.name} — ${p.topic?.name ?? p.chapter?.name} (${p.recommendedActivity})`);
    lines.push(`- Today's study plan: ${planBits.join("; ")}`);
  }

  return lines.join("\n");
}
