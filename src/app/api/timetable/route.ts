import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const entries = await prisma.timetableEntry.findMany({
      where: { userId },
      include: { subject: true },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    });
    return Response.json(entries);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      label: string;
      subjectId?: number | null;
    };

    if (
      typeof body.dayOfWeek !== "number" ||
      !body.startTime?.trim() ||
      !body.endTime?.trim() ||
      !body.label?.trim()
    ) {
      return Response.json({ error: "dayOfWeek, startTime, endTime and label are required" }, { status: 400 });
    }

    if (body.subjectId) {
      const subject = await prisma.subject.findFirst({ where: { id: body.subjectId, userId } });
      if (!subject) return Response.json({ error: "Subject not found" }, { status: 404 });
    }

    const entry = await prisma.timetableEntry.create({
      data: {
        userId,
        dayOfWeek: body.dayOfWeek,
        startTime: body.startTime.trim(),
        endTime: body.endTime.trim(),
        label: body.label.trim(),
        subjectId: body.subjectId ?? null,
      },
    });
    return Response.json(entry);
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

    const existing = await prisma.timetableEntry.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    await prisma.timetableEntry.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
