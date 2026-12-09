import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      subjectId: number;
      name: string;
      unit?: string;
      number?: number;
      termId?: number | null;
      estimatedStudyMinutes?: number;
      textbookReference?: string;
    };
    if (!body.subjectId || !body.name?.trim()) {
      return Response.json({ error: "subjectId and name are required" }, { status: 400 });
    }

    const subject = await prisma.subject.findFirst({ where: { id: body.subjectId, userId } });
    if (!subject) return Response.json({ error: "Subject not found" }, { status: 404 });

    if (body.termId) {
      const term = await prisma.term.findFirst({ where: { id: body.termId, userId } });
      if (!term) return Response.json({ error: "Term not found" }, { status: 404 });
    }

    const count = await prisma.chapter.count({ where: { subjectId: body.subjectId } });
    const chapter = await prisma.chapter.create({
      data: {
        userId,
        subjectId: body.subjectId,
        name: body.name.trim(),
        order: count,
        unit: body.unit?.trim() || null,
        number: body.number ?? null,
        termId: body.termId ?? null,
        estimatedStudyMinutes: body.estimatedStudyMinutes ?? null,
        textbookReference: body.textbookReference?.trim() || null,
      },
    });
    return Response.json(chapter);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      id: number;
      name?: string;
      status?: "pending" | "studying" | "completed" | "revising";
      unit?: string | null;
      number?: number | null;
      termId?: number | null;
      estimatedStudyMinutes?: number | null;
      textbookReference?: string | null;
      learningObjective?: string | null;
    };
    if (!body.id) {
      return Response.json({ error: "id is required" }, { status: 400 });
    }

    const existing = await prisma.chapter.findFirst({ where: { id: body.id, userId } });
    if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

    if (body.termId) {
      const term = await prisma.term.findFirst({ where: { id: body.termId, userId } });
      if (!term) return Response.json({ error: "Term not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
    if (typeof body.status === "string") data.status = body.status;
    if ("unit" in body) data.unit = body.unit?.trim() || null;
    if ("number" in body) data.number = body.number ?? null;
    if ("termId" in body) data.termId = body.termId ?? null;
    if ("estimatedStudyMinutes" in body) data.estimatedStudyMinutes = body.estimatedStudyMinutes ?? null;
    if ("textbookReference" in body) data.textbookReference = body.textbookReference?.trim() || null;
    if ("learningObjective" in body) data.learningObjective = body.learningObjective?.trim() || null;

    const chapter = await prisma.chapter.update({ where: { id: body.id }, data });
    return Response.json(chapter);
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

    const existing = await prisma.chapter.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    await prisma.chapter.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
