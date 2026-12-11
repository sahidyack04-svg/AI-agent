import { generateWeeklyReview, saveWeeklyReviewCorrections, weekStartOf, weekStartDateKey } from "@/lib/weeklyReview";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const weekParam = searchParams.get("week");
    const weekStart = weekStartOf(weekParam ? new Date(weekParam) : new Date());

    const review = await generateWeeklyReview(userId, weekStart);
    return Response.json({ review, weekStartDateKey: weekStartDateKey(weekStart) });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { weekStartDateKey?: string; userCorrections?: string };
    if (!body.weekStartDateKey || body.userCorrections === undefined) {
      return Response.json({ error: "weekStartDateKey and userCorrections are required" }, { status: 400 });
    }
    const result = await saveWeeklyReviewCorrections(userId, body.weekStartDateKey, body.userCorrections);
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ review: result.review });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
