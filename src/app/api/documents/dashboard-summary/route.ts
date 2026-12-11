import { getKnowledgeDashboardSummary } from "@/lib/knowledgeSearch";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const summary = await getKnowledgeDashboardSummary(userId);
    return Response.json(summary);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
