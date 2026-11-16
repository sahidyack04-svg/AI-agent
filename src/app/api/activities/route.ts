import { prisma } from "@/lib/db";

type Activity = { type: "log" | "score" | "reminder"; text: string; date: string };

export async function GET() {
  const [logs, scores, reminders] = await Promise.all([
    prisma.studyLog.findMany({ take: 15, orderBy: { date: "desc" }, include: { chapter: { include: { subject: true } } } }),
    prisma.testScore.findMany({ take: 15, orderBy: { date: "desc" }, include: { subject: true, chapter: true } }),
    prisma.reminder.findMany({ take: 15, where: { done: true }, orderBy: { dueAt: "desc" } }),
  ]);

  const activities: Activity[] = [
    ...logs.map((l) => ({
      type: "log" as const,
      text: `Studied "${l.chapter.name}" (${l.chapter.subject.name})${l.minutes ? ` for ${l.minutes} min` : ""}`,
      date: l.date.toISOString(),
    })),
    ...scores.map((s) => ({
      type: "score" as const,
      text: `Scored ${s.score}/${s.maxScore} in ${s.subject.name}${s.chapter ? ` — ${s.chapter.name}` : ""}${s.label ? ` (${s.label})` : ""}`,
      date: s.date.toISOString(),
    })),
    ...reminders.map((r) => ({
      type: "reminder" as const,
      text: `Completed reminder: ${r.text}`,
      date: r.dueAt.toISOString(),
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return Response.json(activities.slice(0, 20));
}
