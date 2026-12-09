import { prisma } from "@/lib/db";
import { userDateKey } from "@/lib/dateKey";

export type ActivitySource = "task" | "study_log" | "milestone" | "assessment";

/**
 * Records that this user had a qualifying activity today — called ONLY from
 * server-side completion routes after a real mutation succeeds (never a
 * route the frontend can call directly to award itself a streak day). The
 * (userId, dateKey) unique constraint means a second call the same day is a
 * genuine no-op via upsert, not a second day — this is what makes "no more
 * than one streak day per calendar day" a database guarantee.
 */
export async function recordQualifyingActivity(userId: string, source: ActivitySource): Promise<void> {
  const settings = await prisma.settings.findUnique({ where: { userId }, select: { timezone: true } });
  const dateKey = userDateKey(new Date(), settings?.timezone);
  await prisma.dailyActivity.upsert({
    where: { userId_dateKey: { userId, dateKey } },
    update: {},
    create: { userId, dateKey, source },
  });
}

function dateKeyToUTCDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUTCDateKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Pure function (no DB access) so it's directly unit-testable: given every
 * date this user has a qualifying DailyActivity row for, computes the
 * longest-ever consecutive run (never recomputed smaller later, since past
 * rows are immutable) and the CURRENT streak — consecutive active days
 * ending at today if today is already active, or ending at yesterday (not
 * yet broken, just pending today) if today has no activity yet.
 */
export function computeStreakFromDateKeys(dateKeys: string[], todayKey: string): { current: number; longest: number; todayActive: boolean } {
  const uniqueSorted = [...new Set(dateKeys)].sort();
  const activeSet = new Set(uniqueSorted);
  const todayActive = activeSet.has(todayKey);

  let longest = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const key of uniqueSorted) {
    const d = dateKeyToUTCDate(key);
    run = prev && Math.round((d.getTime() - prev.getTime()) / ONE_DAY_MS) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }

  let current = 0;
  let cursor = todayActive ? dateKeyToUTCDate(todayKey) : new Date(dateKeyToUTCDate(todayKey).getTime() - ONE_DAY_MS);
  while (activeSet.has(formatUTCDateKey(cursor))) {
    current += 1;
    cursor = new Date(cursor.getTime() - ONE_DAY_MS);
  }

  return { current, longest, todayActive };
}

export type StreakSummary = {
  currentStreak: number;
  longestStreak: number;
  todayActive: boolean;
  weekly: { dateKey: string; active: boolean }[]; // oldest -> newest, 7 days including today
  recent: { dateKey: string; source: string }[]; // most recent qualifying days, newest first
};

export async function getStreakSummary(userId: string): Promise<StreakSummary> {
  const settings = await prisma.settings.findUnique({ where: { userId }, select: { timezone: true } });
  const todayKey = userDateKey(new Date(), settings?.timezone);

  const rows = await prisma.dailyActivity.findMany({ where: { userId }, orderBy: { dateKey: "desc" } });
  const dateKeys = rows.map((r) => r.dateKey);
  const { current, longest, todayActive } = computeStreakFromDateKeys(dateKeys, todayKey);

  const activeSet = new Set(dateKeys);
  const todayUTC = dateKeyToUTCDate(todayKey);
  const weekly = Array.from({ length: 7 }, (_, i) => {
    const key = formatUTCDateKey(new Date(todayUTC.getTime() - (6 - i) * ONE_DAY_MS));
    return { dateKey: key, active: activeSet.has(key) };
  });

  const recent = rows.slice(0, 10).map((r) => ({ dateKey: r.dateKey, source: r.source }));

  return { currentStreak: current, longestStreak: longest, todayActive, weekly, recent };
}
