import { prisma } from "@/lib/db";

export async function GET() {
  const entries = await prisma.timetableEntry.findMany({
    include: { subject: true },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });
  return Response.json(entries);
}

export async function POST(req: Request) {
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

  const entry = await prisma.timetableEntry.create({
    data: {
      dayOfWeek: body.dayOfWeek,
      startTime: body.startTime.trim(),
      endTime: body.endTime.trim(),
      label: body.label.trim(),
      subjectId: body.subjectId ?? null,
    },
  });
  return Response.json(entry);
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });
  await prisma.timetableEntry.delete({ where: { id } });
  return Response.json({ ok: true });
}
