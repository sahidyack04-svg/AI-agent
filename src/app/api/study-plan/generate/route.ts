import { generateStudyPlan } from "@/lib/studyPlan";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json().catch(() => ({}))) as { rangeDays?: number; goalId?: number; milestoneId?: number };
    const rangeDays = Math.min(31, Math.max(1, body.rangeDays ?? 7));
    const result = await generateStudyPlan(userId, rangeDays, { goalId: body.goalId, milestoneId: body.milestoneId });
    return Response.json(result);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
