import { prisma } from "@/lib/db";
import { generateAssessmentForUser } from "@/lib/assessmentGeneration";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const subjectId = searchParams.get("subjectId");
    const kind = searchParams.get("kind");

    const assessments = await prisma.assessment.findMany({
      where: {
        userId,
        subjectId: subjectId ? Number(subjectId) : undefined,
        kind: kind ?? undefined,
      },
      orderBy: { createdAt: "desc" },
      include: {
        subject: { select: { name: true } },
        chapter: { select: { name: true } },
        topic: { select: { name: true } },
        _count: { select: { questions: true } },
      },
    });
    return Response.json(assessments);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }

  const body = (await req.json()) as {
    subjectId: number;
    chapterId?: number | null;
    topicId?: number | null;
    kind?: "diagnostic" | "practice";
    difficulty?: string;
    count?: number;
  };

  const result = await generateAssessmentForUser(userId, body);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({
    ...result.assessment,
    questions: result.assessment.questions.map((q) => ({ ...q, correctAnswer: null, options: q.options ? JSON.parse(q.options) : null })),
  });
}
