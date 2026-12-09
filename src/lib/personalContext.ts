import { prisma } from "@/lib/db";
import { addDays, localDateKey, parseDateKey } from "@/lib/dateKey";
import { computeReadingStreak } from "@/lib/reading";

/**
 * Compact personal-context block for today's tasks, active reading, and
 * pending reminders — same "only what's actually saved" rule as
 * academicContext.ts. Only injected when the chat message looks relevant
 * (see PERSONAL_KEYWORDS gate in src/app/api/chat/route.ts).
 */
export async function buildPersonalContextBlock(userId: string): Promise<string> {
  const today = parseDateKey(localDateKey());
  const lines: string[] = [];

  const tasks = await prisma.dailyTask.findMany({
    where: { userId, date: today, status: { in: ["todo", "in_progress"] } },
    orderBy: [{ order: "asc" }],
  });
  if (tasks.length) {
    lines.push(`- Today's planned tasks: ${tasks.map((t) => t.title).join("; ")}`);
  }

  const yesterday = addDays(today, -1);
  const yesterdayTasks = await prisma.dailyTask.findMany({
    where: { userId, date: yesterday },
    orderBy: [{ order: "asc" }],
  });
  if (yesterdayTasks.length) {
    const done = yesterdayTasks.filter((t) => t.status === "completed").map((t) => t.title);
    const notDone = yesterdayTasks.filter((t) => t.status !== "completed").map((t) => t.title);
    const bits = [
      done.length ? `completed: ${done.join(", ")}` : null,
      notDone.length ? `not completed: ${notDone.join(", ")}` : null,
    ].filter(Boolean);
    lines.push(`- Yesterday's plan (${bits.join("; ")}).`);
  }

  const activeBook = await prisma.book.findFirst({ where: { userId, status: "reading" }, orderBy: { startedAt: "desc" } });
  if (activeBook) {
    const streak = await computeReadingStreak(userId);
    const pageInfo = activeBook.totalPages ? ` (page ${activeBook.currentPage} of ${activeBook.totalPages})` : "";
    const streakInfo = streak > 0 ? `, ${streak}-day reading streak` : "";
    lines.push(`- Currently reading: ${activeBook.title}${pageInfo}${streakInfo}`);
  }

  const pendingReminders = await prisma.reminder.count({ where: { userId, done: false, status: { not: "cancelled" } } });
  if (pendingReminders > 0) {
    lines.push(`- ${pendingReminders} pending reminder${pendingReminders === 1 ? "" : "s"}.`);
  }

  if (lines.length === 0) return "";
  return `The user's current personal/daily state (use this, don't ask what they already told you):\n${lines.join("\n")}`;
}

const LANGUAGE_NAMES: Record<string, string> = {
  "ta-IN": "Tamil",
  "hi-IN": "Hindi",
  "es-ES": "Spanish",
  "fr-FR": "French",
};

/** A one-line reply-language hint for non-English speech locales; omitted for English variants. */
export function languageHint(speechLang: string): string {
  const name = LANGUAGE_NAMES[speechLang];
  return name ? `The user's preferred spoken language is ${name}. Reply in ${name} unless they write to you in English.` : "";
}
