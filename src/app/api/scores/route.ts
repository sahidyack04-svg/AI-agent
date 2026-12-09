import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const scores = await prisma.testScore.findMany({
      where: { userId },
      orderBy: { date: "desc" },
      take: 20,
      include: { subject: true, chapter: true },
    });
    return Response.json(scores);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      subjectId: number;
      chapterId?: number | null;
      score: number;
      maxScore: number;
      label?: string;
      examType?: string;
    };

    if (!body.subjectId || typeof body.score !== "number" || typeof body.maxScore !== "number") {
      return Response.json({ error: "subjectId, score and maxScore are required" }, { status: 400 });
    }

    const subject = await prisma.subject.findFirst({ where: { id: body.subjectId, userId } });
    if (!subject) return Response.json({ error: "Subject not found" }, { status: 404 });
    if (body.chapterId) {
      const chapter = await prisma.chapter.findFirst({ where: { id: body.chapterId, userId } });
      if (!chapter) return Response.json({ error: "Chapter not found" }, { status: 404 });
    }

    const created = await prisma.testScore.create({
      data: {
        userId,
        subjectId: body.subjectId,
        chapterId: body.chapterId ?? null,
        score: body.score,
        maxScore: body.maxScore,
        label: body.label?.trim() || null,
        examType: body.examType?.trim() || null,
        source: "manual",
        verified: true,
      },
    });
    return Response.json(created);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
