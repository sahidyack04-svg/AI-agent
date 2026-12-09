import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

const PAGE_SIZE = 7;

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const cursor = searchParams.get("cursor");
    const q = searchParams.get("q")?.trim();

    const where = {
      userId,
      ...(q
        ? {
            OR: [
              { title: { contains: q } },
              { messages: { some: { content: { contains: q } } } },
            ],
          }
        : {}),
    };

    const conversations = await prisma.conversation.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: PAGE_SIZE + 1,
      ...(cursor ? { skip: 1, cursor: { id: Number(cursor) } } : {}),
    });

    const hasMore = conversations.length > PAGE_SIZE;
    const page = conversations.slice(0, PAGE_SIZE);

    return Response.json({
      conversations: page,
      nextCursor: hasMore ? page[page.length - 1].id : null,
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST() {
  try {
    const userId = await requireUserId();
    const conversation = await prisma.conversation.create({ data: { title: "New chat", userId } });
    return Response.json(conversation);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE() {
  try {
    const userId = await requireUserId();
    await prisma.conversation.deleteMany({ where: { userId } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
