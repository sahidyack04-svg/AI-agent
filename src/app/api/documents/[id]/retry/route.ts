import { retryDocumentProcessing } from "@/lib/knowledgeSearch";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const documentId = Number(id);
    if (!documentId) return Response.json({ error: "invalid id" }, { status: 400 });

    const result = await retryDocumentProcessing(userId, documentId);
    if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
