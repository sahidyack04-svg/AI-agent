import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const terms = await prisma.term.findMany({
      where: { userId },
      orderBy: { order: "asc" },
      include: { chapters: { include: { subject: true } } },
    });
    return Response.json(terms);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      name: string;
      startDate?: string | null;
      endDate?: string | null;
      examDate?: string | null;
      syllabusCoverage?: string | null;
    };

    if (!body.name?.trim()) {
      return Response.json({ error: "name is required" }, { status: 400 });
    }

    const count = await prisma.term.count({ where: { userId } });
    const term = await prisma.term.create({
      data: {
        userId,
        name: body.name.trim(),
        startDate: body.startDate ? new Date(body.startDate) : null,
        endDate: body.endDate ? new Date(body.endDate) : null,
        examDate: body.examDate ? new Date(body.examDate) : null,
        syllabusCoverage: body.syllabusCoverage?.trim() || null,
        order: count,
      },
    });
    return Response.json(term);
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
      startDate?: string | null;
      endDate?: string | null;
      examDate?: string | null;
      syllabusCoverage?: string | null;
      status?: string;
    };

    if (!body.id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.term.findFirst({ where: { id: body.id, userId } });
    if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

    const data: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
    if ("startDate" in body) data.startDate = body.startDate ? new Date(body.startDate) : null;
    if ("endDate" in body) data.endDate = body.endDate ? new Date(body.endDate) : null;
    if ("examDate" in body) data.examDate = body.examDate ? new Date(body.examDate) : null;
    if ("syllabusCoverage" in body) data.syllabusCoverage = body.syllabusCoverage?.trim() || null;
    if (typeof body.status === "string") data.status = body.status;

    const term = await prisma.term.update({ where: { id: body.id }, data });
    return Response.json(term);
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

    const existing = await prisma.term.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ error: "Term not found or already removed." }, { status: 404 });

    try {
      // Deleting a term clears termId on any chapters assigned to it (optional FK, no cascade
      // delete) rather than being blocked, so the only realistic failure here is a missing id.
      await prisma.term.delete({ where: { id } });
    } catch {
      return Response.json({ error: "Term not found or already removed." }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
