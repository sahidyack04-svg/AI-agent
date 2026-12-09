import { computeStudyRecommendations } from "@/lib/studyRecommendation";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const recommendations = await computeStudyRecommendations(userId);
    return Response.json(recommendations);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
