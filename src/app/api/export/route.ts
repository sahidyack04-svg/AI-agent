import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse } from "@/lib/session";

export async function GET() {
  const userId = await requireUserId().catch(() => null);
  if (!userId) return unauthorizedResponse();

  const settings = await prisma.settings.findUnique({ where: { userId } });
  const subjects = await prisma.subject.findMany({
    where: { userId },
    orderBy: { name: "asc" },
    include: { chapters: { include: { topics: true, term: true } } },
  });
  const terms = await prisma.term.findMany({ where: { userId }, orderBy: { order: "asc" } });
  const scores = await prisma.testScore.findMany({ where: { userId }, orderBy: { date: "asc" }, include: { subject: { select: { name: true } }, chapter: { select: { name: true } } } });
  const assessments = await prisma.assessment.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { subject: { select: { name: true } }, chapter: { select: { name: true } }, topic: { select: { name: true } }, questions: true },
  });

  const payload = {
    manifest: {
      exportedAt: new Date().toISOString(),
      includes: [
        "Academic profile (grade, curriculum, exam system, academic year, target exam, school information)",
        "Subjects, chapters, topics, and term assignments",
        "Academic year terms",
        `${scores.length} previous test/exam result(s)`,
        `${assessments.length} diagnostic/practice assessment(s) with their questions and answers`,
      ],
      excludes: "App preferences (voice, theme, location, WhatsApp settings) and conversation history — this is an academic-data export only.",
    },
    academicProfile: settings
      ? {
          grade: settings.grade,
          curriculum: settings.curriculum,
          examSystem: settings.examSystem,
          academicYear: settings.academicYear,
          targetExam: settings.targetExam,
          schoolName: settings.schoolName,
          schoolLocation: settings.schoolLocation,
          schoolWebsite: settings.schoolWebsite,
          schoolCalendarNotes: settings.schoolCalendarNotes,
          schoolWorkingDays: settings.schoolWorkingDays,
          schoolExamScheduleNotes: settings.schoolExamScheduleNotes,
          mediumOfInstruction: settings.mediumOfInstruction,
          classSection: settings.classSection,
        }
      : null,
    terms,
    subjects,
    previousResults: scores,
    assessments: assessments.map((a) => ({
      ...a,
      questions: a.questions.map((q) => ({ ...q, options: q.options ? JSON.parse(q.options) : null })),
    })),
  };

  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="aira-academic-export-${date}.json"`,
    },
  });
}
