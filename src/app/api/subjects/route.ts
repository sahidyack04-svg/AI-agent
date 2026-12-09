import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { computeWeaknessAnalysis } from "@/lib/weakness";

export async function GET() {
  try {
    const userId = await requireUserId();
    const subjects = await prisma.subject.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      include: {
        chapters: { orderBy: { order: "asc" }, include: { topics: { orderBy: { order: "asc" } }, term: true } },
        scores: { orderBy: { date: "desc" }, take: 10 },
      },
    });

    // Reuse the same real-evidence engine the chat prompt and Mastery tab use
    // (src/lib/weakness.ts), instead of each surface re-deriving its own
    // cruder "weak chapter" heuristic from raw scores.
    const weakness = await computeWeaknessAnalysis(userId);
    const weakChapterIds = new Set(weakness.filter((n) => n.status === "weak").map((n) => n.chapterId));
    const withWeakFlag = subjects.map((s) => ({
      ...s,
      chapters: s.chapters.map((c) => ({ ...c, weak: weakChapterIds.has(c.id) })),
    }));

    return Response.json(withWeakFlag);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

type SubjectFields = {
  name?: string;
  difficulty?: string | null;
  priorityToImprove?: boolean;
  targetScore?: number | null;
  targetGrade?: string | null;
  confirmed?: boolean;
  code?: string | null;
  subjectType?: string | null;
  textbook?: string | null;
  teacherName?: string | null;
  examStructureType?: string | null;
  examMaxMarks?: number | null;
  examWrittenMarks?: number | null;
  examPracticalMarks?: number | null;
  examInternalMarks?: number | null;
  examMcqMarks?: number | null;
  examTheoryMarks?: number | null;
  examDurationMinutes?: number | null;
  examDate?: string | null;
};

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as SubjectFields & { name: string };

    if (!body.name?.trim()) {
      return Response.json({ error: "name is required" }, { status: 400 });
    }

    const subject = await prisma.subject.create({
      data: {
        userId,
        name: body.name.trim(),
        difficulty: body.difficulty?.trim() || null,
        priorityToImprove: body.priorityToImprove ?? false,
        targetScore: body.targetScore ?? null,
        targetGrade: body.targetGrade?.trim() || null,
        confirmed: body.confirmed ?? true,
        code: body.code?.trim() || null,
        subjectType: body.subjectType?.trim() || null,
        textbook: body.textbook?.trim() || null,
        teacherName: body.teacherName?.trim() || null,
        examStructureType: body.examStructureType?.trim() || null,
        examMaxMarks: body.examMaxMarks ?? null,
        examWrittenMarks: body.examWrittenMarks ?? null,
        examPracticalMarks: body.examPracticalMarks ?? null,
        examInternalMarks: body.examInternalMarks ?? null,
        examMcqMarks: body.examMcqMarks ?? null,
        examTheoryMarks: body.examTheoryMarks ?? null,
        examDurationMinutes: body.examDurationMinutes ?? null,
        examDate: body.examDate ? new Date(body.examDate) : null,
      },
    });
    return Response.json(subject);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as SubjectFields & { id: number };

    if (!body.id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.subject.findFirst({ where: { id: body.id, userId } });
    if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

    const data: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
    if ("difficulty" in body) data.difficulty = body.difficulty?.trim() || null;
    if (typeof body.priorityToImprove === "boolean") data.priorityToImprove = body.priorityToImprove;
    if ("targetScore" in body) data.targetScore = body.targetScore ?? null;
    if ("targetGrade" in body) data.targetGrade = body.targetGrade?.trim() || null;
    if (typeof body.confirmed === "boolean") data.confirmed = body.confirmed;
    if ("code" in body) data.code = body.code?.trim() || null;
    if ("subjectType" in body) data.subjectType = body.subjectType?.trim() || null;
    if ("textbook" in body) data.textbook = body.textbook?.trim() || null;
    if ("teacherName" in body) data.teacherName = body.teacherName?.trim() || null;
    if ("examStructureType" in body) data.examStructureType = body.examStructureType?.trim() || null;
    if ("examMaxMarks" in body) data.examMaxMarks = body.examMaxMarks ?? null;
    if ("examWrittenMarks" in body) data.examWrittenMarks = body.examWrittenMarks ?? null;
    if ("examPracticalMarks" in body) data.examPracticalMarks = body.examPracticalMarks ?? null;
    if ("examInternalMarks" in body) data.examInternalMarks = body.examInternalMarks ?? null;
    if ("examMcqMarks" in body) data.examMcqMarks = body.examMcqMarks ?? null;
    if ("examTheoryMarks" in body) data.examTheoryMarks = body.examTheoryMarks ?? null;
    if ("examDurationMinutes" in body) data.examDurationMinutes = body.examDurationMinutes ?? null;
    if ("examDate" in body) data.examDate = body.examDate ? new Date(body.examDate) : null;

    const subject = await prisma.subject.update({ where: { id: body.id }, data });
    return Response.json(subject);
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

    const existing = await prisma.subject.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    try {
      await prisma.subject.delete({ where: { id } });
    } catch {
      return Response.json(
        { error: "Can't remove a subject that already has chapters or recorded scores — remove those first." },
        { status: 409 },
      );
    }
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
