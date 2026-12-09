import { computeWeaknessAnalysis } from "@/lib/weakness";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const subjectId = searchParams.get("subjectId");
    const nodes = await computeWeaknessAnalysis(userId, subjectId ? Number(subjectId) : undefined);
    return Response.json(nodes);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
