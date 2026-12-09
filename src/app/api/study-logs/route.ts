import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { recordQualifyingActivity } from "@/lib/streaks";
import { awardLeaderboardPoints } from "@/lib/leaderboard";

export async function GET() {
  try {
    const userId = await requireUserId();
    const logs = await prisma.studyLog.findMany({
      where: { userId },
      orderBy: { date: "desc" },
      take: 20,
      include: { chapter: { include: { subject: true } } },
    });
    return Response.json(logs);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { chapterId: number; minutes?: number; notes?: string };
    if (!body.chapterId) {
      return Response.json({ error: "chapterId is required" }, { status: 400 });
    }

    const chapter = await prisma.chapter.findFirst({ where: { id: body.chapterId, userId } });
    if (!chapter) return Response.json({ error: "Chapter not found" }, { status: 404 });

    const log = await prisma.studyLog.create({
      data: { userId, chapterId: body.chapterId, minutes: body.minutes ?? null, notes: body.notes?.trim() || null },
    });

    await recordQualifyingActivity(userId, "study_log");
    await awardLeaderboardPoints(userId, "study_session", "StudyLog", log.id);

    return Response.json(log);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
