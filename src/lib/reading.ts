import { prisma } from "@/lib/db";
import { addDays, localDateKey, startOfLocalDay } from "@/lib/dateKey";

/**
 * Consecutive calendar days (local time) with at least one real reading
 * session, counting back from today. If today has no session yet, that's
 * not treated as a broken streak (the day isn't over) — counting starts from
 * yesterday instead. Based entirely on actual ReadingSession rows.
 */
export async function computeReadingStreak(userId: string): Promise<number> {
  const sessions = await prisma.readingSession.findMany({ where: { userId }, select: { date: true } });
  const dateKeys = new Set(sessions.map((s) => localDateKey(s.date)));

  let cursor = startOfLocalDay();
  if (!dateKeys.has(localDateKey(cursor))) {
    cursor = addDays(cursor, -1);
  }

  let streak = 0;
  while (dateKeys.has(localDateKey(cursor))) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
