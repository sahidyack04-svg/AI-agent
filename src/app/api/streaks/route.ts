import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { getStreakSummary } from "@/lib/streaks";

export async function GET() {
  try {
    const userId = await requireUserId();
    const summary = await getStreakSummary(userId);
    return Response.json(summary);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
