import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { recordQualifyingActivity } from "@/lib/streaks";
import { awardLeaderboardPoints } from "@/lib/leaderboard";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);
    const assessment = await prisma.assessment.findFirst({ where: { id, userId }, include: { questions: true } });
    if (!assessment) return Response.json({ error: "Assessment not found" }, { status: 404 });
    if (assessment.status === "completed") {
      return Response.json({ error: "This assessment is already completed." }, { status: 409 });
    }

    const answered = assessment.questions.filter((q) => q.answeredAt !== null);
    if (answered.length === 0) {
      return Response.json({ error: "Answer at least one question before completing." }, { status: 422 });
    }

    // Score only what was actually answered — an unanswered question is
    // "not attempted," not "wrong," and must never drag down scorePercent
    // (which feeds subjectPerformance/weak-topic/report calculations).
    const totalMax = answered.reduce((sum, q) => sum + q.maxScore, 0);
    const totalScored = answered.reduce((sum, q) => sum + (q.scoreAwarded ?? 0), 0);
    const scorePercent = totalMax > 0 ? Math.round((totalScored / totalMax) * 100) : 0;

    const updated = await prisma.assessment.update({
      where: { id },
      data: { status: "completed", completedAt: new Date(), scorePercent },
    });

    // The "already completed" guard above means this route only ever
    // reaches here once per assessment, so this is always a fresh completion.
    await recordQualifyingActivity(userId, "assessment");
    await awardLeaderboardPoints(userId, "learning_activity", "Assessment", updated.id);

    return Response.json(updated);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
