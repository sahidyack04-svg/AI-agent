import { prisma } from "@/lib/db";
import { parseFile, MAX_FILE_BYTES } from "@/lib/fileParsing";
import { createAndProcessDocument } from "@/lib/knowledgeSearch";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const collectionId = searchParams.get("collectionId") ? Number(searchParams.get("collectionId")) : undefined;
    const status = searchParams.get("status") ?? undefined;
    const includeArchived = searchParams.get("archived") === "true";

    const documents = await prisma.document.findMany({
      where: {
        userId,
        archived: includeArchived ? undefined : false,
        ...(collectionId ? { collectionId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, fileName: true, mimeType: true, sizeBytes: true, status: true, error: true, pageCount: true, collectionId: true, archived: true, createdAt: true },
    });
    return Response.json({ documents });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const form = await req.formData();
    const file = form.get("file");
    const collectionIdRaw = form.get("collectionId");

    if (!(file instanceof File)) {
      return Response.json({ error: "No file provided" }, { status: 400 });
    }
    if (file.size > MAX_FILE_BYTES) {
      return Response.json({ error: `File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Limit is 15 MB.` }, { status: 413 });
    }

    let collectionId: number | null = null;
    if (typeof collectionIdRaw === "string" && collectionIdRaw) {
      const collection = await prisma.documentCollection.findFirst({ where: { id: Number(collectionIdRaw), userId } });
      if (!collection) return Response.json({ error: "Collection not found." }, { status: 404 });
      collectionId = collection.id;
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const parsed = await parseFile(buffer, file.name, file.type);

    const result = await createAndProcessDocument(userId, {
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
      dataBase64: buffer.toString("base64"),
      extractedText: parsed.text,
      parseError: parsed.error,
      collectionId,
    });

    if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
    if (result.duplicate) {
      return Response.json({ duplicate: true, existingDocumentId: result.existingDocumentId, message: "This file's content matches a document you've already uploaded — nothing new was created." });
    }
    return Response.json({ document: result.document, notes: parsed.notes });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
