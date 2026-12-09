import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const pending = await prisma.pendingResultExtraction.findMany({
      where: { userId, status: "pending_review" },
      orderBy: { createdAt: "desc" },
    });
    return Response.json(
      pending.map((p) => ({ ...p, parsedJson: undefined, results: JSON.parse(p.parsedJson) })),
    );
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

type ConfirmedRow = {
  subjectId?: number;
  subjectName?: string;
  score: number;
  maxScore: number;
  examType?: string;
  date?: string;
  chapterOrTopic?: string;
};

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { pendingId?: number; rows: ConfirmedRow[] };

    if (!Array.isArray(body.rows) || body.rows.length === 0) {
      return Response.json({ error: "No rows to confirm" }, { status: 400 });
    }

    const created = [];
    for (const row of body.rows) {
      if (typeof row.score !== "number" || typeof row.maxScore !== "number" || row.maxScore <= 0) continue;

      let subjectId = row.subjectId;
      if (subjectId) {
        const owned = await prisma.subject.findFirst({ where: { id: subjectId, userId } });
        if (!owned) continue;
      }
      if (!subjectId && row.subjectName?.trim()) {
        const subject = await prisma.subject.upsert({
          where: { userId_name: { userId, name: row.subjectName.trim() } },
          update: {},
          create: { userId, name: row.subjectName.trim() },
        });
        subjectId = subject.id;
      }
      if (!subjectId) continue;

      const score = await prisma.testScore.create({
        data: {
          userId,
          subjectId,
          score: row.score,
          maxScore: row.maxScore,
          label: row.chapterOrTopic?.trim() || null,
          examType: row.examType?.trim() || null,
          date: row.date ? new Date(row.date) : undefined,
          source: "upload",
          verified: true,
        },
      });
      created.push(score);
    }

    if (body.pendingId) {
      await prisma.pendingResultExtraction
        .updateMany({ where: { id: body.pendingId, userId }, data: { status: "applied" } })
        .catch(() => {});
    }

    return Response.json({ created: created.length });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) return Response.json({ error: "id is required" }, { status: 400 });
    await prisma.pendingResultExtraction.updateMany({ where: { id, userId }, data: { status: "discarded" } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
