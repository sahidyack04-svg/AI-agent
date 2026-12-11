import { startFocusSession, getFocusHistory } from "@/lib/focusSessions";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const sessions = await getFocusHistory(userId);
    return Response.json({ sessions });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { plannedMinutes?: number; taskId?: number; projectTaskId?: number };
    if (!body.plannedMinutes || body.plannedMinutes <= 0) {
      return Response.json({ error: "plannedMinutes must be a positive number" }, { status: 400 });
    }
    const result = await startFocusSession(userId, { plannedMinutes: body.plannedMinutes, taskId: body.taskId, projectTaskId: body.projectTaskId });
    if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
    return Response.json({ session: result.session });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
