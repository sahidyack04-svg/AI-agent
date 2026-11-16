import { prisma } from "@/lib/db";

export async function GET() {
  const logs = await prisma.studyLog.findMany({
    orderBy: { date: "desc" },
    take: 20,
    include: { chapter: { include: { subject: true } } },
  });
  return Response.json(logs);
}

export async function POST(req: Request) {
  const body = (await req.json()) as { chapterId: number; minutes?: number; notes?: string };
  if (!body.chapterId) {
    return Response.json({ error: "chapterId is required" }, { status: 400 });
  }
  const log = await prisma.studyLog.create({
    data: { chapterId: body.chapterId, minutes: body.minutes ?? null, notes: body.notes?.trim() || null },
  });
  return Response.json(log);
}
