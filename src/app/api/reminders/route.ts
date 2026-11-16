import { prisma } from "@/lib/db";

export async function GET() {
  const reminders = await prisma.reminder.findMany({ orderBy: { dueAt: "asc" } });
  return Response.json(reminders);
}

export async function POST(req: Request) {
  const body = (await req.json()) as { text: string; dueAt: string };
  if (!body.text?.trim() || !body.dueAt) {
    return Response.json({ error: "text and dueAt are required" }, { status: 400 });
  }
  const reminder = await prisma.reminder.create({
    data: { text: body.text.trim(), dueAt: new Date(body.dueAt) },
  });
  return Response.json(reminder);
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as { id: number; done: boolean };
  if (!body.id || typeof body.done !== "boolean") {
    return Response.json({ error: "id and done are required" }, { status: 400 });
  }
  const reminder = await prisma.reminder.update({ where: { id: body.id }, data: { done: body.done } });
  return Response.json(reminder);
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });
  await prisma.reminder.delete({ where: { id } });
  return Response.json({ ok: true });
}
