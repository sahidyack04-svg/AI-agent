import { computeWeeklyProgress } from "@/lib/weeklyProgress";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const progress = await computeWeeklyProgress(userId);
    return Response.json(progress);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
