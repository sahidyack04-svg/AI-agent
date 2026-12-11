import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const collections = await prisma.documentCollection.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      include: { _count: { select: { documents: true } } },
    });
    return Response.json({ collections: collections.map((c) => ({ id: c.id, name: c.name, documentCount: c._count.documents })) });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { name?: string };
    const name = body.name?.trim();
    if (!name) return Response.json({ error: "name is required" }, { status: 400 });

    const existing = await prisma.documentCollection.findFirst({ where: { userId, name: { equals: name, mode: "insensitive" } } });
    if (existing) return Response.json({ collection: existing, deduped: true });

    const collection = await prisma.documentCollection.create({ data: { userId, name } });
    return Response.json({ collection });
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

    const existing = await prisma.documentCollection.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    // Deleting a collection never deletes the documents in it — they just become uncategorized.
    await prisma.document.updateMany({ where: { collectionId: id, userId }, data: { collectionId: null } });
    await prisma.documentCollection.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
