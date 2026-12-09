import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { getLeaderboard, type LeaderboardPeriod } from "@/lib/leaderboard";
import { getStreakSummary } from "@/lib/streaks";

const PERIODS: LeaderboardPeriod[] = ["weekly", "monthly", "all_time"];

// Public to every authenticated user (any member can see who opted in), but
// NEVER exposes anything beyond opted-in members' display name, points and
// streak — no email, no tasks, no conversations, no academic records. Only
// the caller's own row additionally includes isSelf, so the UI can highlight
// it without the response leaking which rows besides the caller's own are
// "real" accounts vs anything else.
export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const periodParam = searchParams.get("period");
    const period: LeaderboardPeriod = (PERIODS as string[]).includes(periodParam ?? "") ? (periodParam as LeaderboardPeriod) : "weekly";

    const rows = await getLeaderboard(period);
    const settings = await prisma.settings.findUnique({ where: { userId }, select: { leaderboardOptIn: true } });

    const withStreaks = await Promise.all(
      rows.map(async (r) => {
        const { currentStreak } = await getStreakSummary(r.userId);
        return { displayName: r.displayName, points: r.points, currentStreak, isSelf: r.userId === userId };
      }),
    );

    return Response.json({ period, optedIn: settings?.leaderboardOptIn ?? false, rows: withStreaks });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
