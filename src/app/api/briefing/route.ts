import { buildDailyBriefing } from "@/lib/dailyBriefing";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const briefing = await buildDailyBriefing(userId);
    return Response.json(briefing);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
