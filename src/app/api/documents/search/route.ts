import { searchDocuments } from "@/lib/knowledgeSearch";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { query?: string; documentId?: number; collectionId?: number; limit?: number };
    const query = body.query?.trim();
    if (!query) return Response.json({ error: "query is required" }, { status: 400 });

    const result = await searchDocuments(userId, query, { documentId: body.documentId, collectionId: body.collectionId, limit: body.limit });
    return Response.json(result);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
