import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);

    const conversation = await prisma.conversation.findFirst({ where: { id, userId } });
    if (!conversation) return Response.json({ error: "Not found" }, { status: 404 });

    const messages = await prisma.conversationMessage.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: "asc" },
      include: { attachments: true },
    });
    return Response.json(messages);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);
    const { title } = (await req.json()) as { title?: string };
    if (!title?.trim()) return Response.json({ error: "title is required" }, { status: 400 });

    const existing = await prisma.conversation.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

    const updated = await prisma.conversation.update({ where: { id }, data: { title: title.trim() } });
    return Response.json(updated);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);
    if (!Number.isInteger(id)) {
      return Response.json({ error: "Invalid conversation id" }, { status: 400 });
    }

    const existing = await prisma.conversation.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    await prisma.conversation.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    // Prisma P2025: record to delete does not exist — already gone, which is a
    // success state for a delete, not a failure the client should retry on.
    if (err instanceof Error && "code" in err && (err as { code?: string }).code === "P2025") {
      return Response.json({ ok: true, alreadyDeleted: true });
    }
    return Response.json({ error: "Couldn't delete this conversation. Try again." }, { status: 500 });
  }
}
