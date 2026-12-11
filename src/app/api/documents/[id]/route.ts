import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const documentId = Number(id);
    if (!documentId) return Response.json({ error: "invalid id" }, { status: 400 });

    const document = await prisma.document.findFirst({
      where: { id: documentId, userId },
      include: {
        collection: { select: { id: true, name: true } },
        chunks: { orderBy: { order: "asc" }, select: { id: true, pageNumber: true, order: true, text: true } },
      },
    });
    if (!document) return Response.json({ error: "Document not found" }, { status: 404 });

    const { dataBase64, ...rest } = document;
    return Response.json({ document: { ...rest, hasOriginalFile: Boolean(dataBase64) } });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const documentId = Number(id);
    if (!documentId) return Response.json({ error: "invalid id" }, { status: 400 });

    const existing = await prisma.document.findFirst({ where: { id: documentId, userId } });
    if (!existing) return Response.json({ error: "Document not found" }, { status: 404 });

    const body = (await req.json()) as { fileName?: string; collectionId?: number | null; archived?: boolean };
    const data: Record<string, unknown> = {};
    if (body.fileName?.trim()) data.fileName = body.fileName.trim();
    if (body.collectionId !== undefined) {
      if (body.collectionId !== null) {
        const collection = await prisma.documentCollection.findFirst({ where: { id: body.collectionId, userId } });
        if (!collection) return Response.json({ error: "Collection not found." }, { status: 404 });
      }
      data.collectionId = body.collectionId;
    }
    if (typeof body.archived === "boolean") data.archived = body.archived;

    const updated = await prisma.document.update({ where: { id: documentId }, data });
    return Response.json({ document: { id: updated.id, fileName: updated.fileName, collectionId: updated.collectionId, archived: updated.archived } });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

// Safe removal: the client confirms with the user before calling this — once
// called, the document and its chunks are genuinely deleted (cascade), not
// just archived. Archiving (PATCH { archived: true }) is the reversible option.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const documentId = Number(id);
    if (!documentId) return Response.json({ error: "invalid id" }, { status: 400 });

    const existing = await prisma.document.findFirst({ where: { id: documentId, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    await prisma.document.delete({ where: { id: documentId } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
