import { prisma } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const messages = await prisma.conversationMessage.findMany({
    where: { conversationId: id },
    orderBy: { createdAt: "asc" },
    include: { attachments: true },
  });
  return Response.json(messages);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { title } = (await req.json()) as { title?: string };
  if (!title?.trim()) return Response.json({ error: "title is required" }, { status: 400 });
  const updated = await prisma.conversation.update({ where: { id }, data: { title: title.trim() } });
  return Response.json(updated);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  await prisma.conversation.delete({ where: { id } });
  return Response.json({ ok: true });
}
