import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  const body = (await req.json()) as { subjectId: number; name: string };
  if (!body.subjectId || !body.name?.trim()) {
    return Response.json({ error: "subjectId and name are required" }, { status: 400 });
  }
  const count = await prisma.chapter.count({ where: { subjectId: body.subjectId } });
  const chapter = await prisma.chapter.create({
    data: { subjectId: body.subjectId, name: body.name.trim(), order: count },
  });
  return Response.json(chapter);
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as { id: number; status: "pending" | "completed" | "revising" };
  if (!body.id || !body.status) {
    return Response.json({ error: "id and status are required" }, { status: 400 });
  }
  const chapter = await prisma.chapter.update({ where: { id: body.id }, data: { status: body.status } });
  return Response.json(chapter);
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });
  await prisma.chapter.delete({ where: { id } });
  return Response.json({ ok: true });
}
