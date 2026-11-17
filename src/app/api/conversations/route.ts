import { prisma } from "@/lib/db";

const PAGE_SIZE = 7;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const cursor = searchParams.get("cursor");
  const q = searchParams.get("q")?.trim();

  const where = q
    ? {
        OR: [
          { title: { contains: q } },
          { messages: { some: { content: { contains: q } } } },
        ],
      }
    : {};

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
}

export async function POST() {
  const conversation = await prisma.conversation.create({ data: { title: "New chat" } });
  return Response.json(conversation);
}

export async function DELETE() {
  await prisma.conversation.deleteMany({});
  return Response.json({ ok: true });
}
