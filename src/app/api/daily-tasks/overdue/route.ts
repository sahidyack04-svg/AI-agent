import { getOverdueTasks } from "@/lib/overdueTasks";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const tasks = await getOverdueTasks(userId);
    return Response.json(tasks);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
