import { prisma } from "@/lib/db";

export async function GET() {
  const scores = await prisma.testScore.findMany({
    orderBy: { date: "desc" },
    take: 20,
    include: { subject: true, chapter: true },
  });
  return Response.json(scores);
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    subjectId: number;
    chapterId?: number | null;
    score: number;
    maxScore: number;
    label?: string;
  };

  if (!body.subjectId || typeof body.score !== "number" || typeof body.maxScore !== "number") {
    return Response.json({ error: "subjectId, score and maxScore are required" }, { status: 400 });
  }

  const created = await prisma.testScore.create({
    data: {
      subjectId: body.subjectId,
      chapterId: body.chapterId ?? null,
      score: body.score,
      maxScore: body.maxScore,
      label: body.label?.trim() || null,
    },
  });
  return Response.json(created);
}
