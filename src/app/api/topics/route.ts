import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { chapterId: number; name: string; learningObjective?: string };
    if (!body.chapterId || !body.name?.trim()) {
      return Response.json({ error: "chapterId and name are required" }, { status: 400 });
    }

    const chapter = await prisma.chapter.findFirst({ where: { id: body.chapterId, userId } });
    if (!chapter) return Response.json({ error: "Chapter not found" }, { status: 404 });

    const count = await prisma.topic.count({ where: { chapterId: body.chapterId } });
    const topic = await prisma.topic.create({
      data: {
        userId,
        chapterId: body.chapterId,
        name: body.name.trim(),
        learningObjective: body.learningObjective?.trim() || null,
        order: count,
      },
    });
    return Response.json(topic);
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
      learningObjective?: string | null;
      status?: "pending" | "studying" | "completed" | "revising";
    };
    if (!body.id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.topic.findFirst({ where: { id: body.id, userId } });
    if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

    const data: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
    if ("learningObjective" in body) data.learningObjective = body.learningObjective?.trim() || null;
    if (typeof body.status === "string") data.status = body.status;

    const topic = await prisma.topic.update({ where: { id: body.id }, data });
    return Response.json(topic);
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

    const existing = await prisma.topic.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    await prisma.topic.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
