import { endFocusSession, FOCUS_STATUSES, type FocusStatus } from "@/lib/focusSessions";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const sessionId = Number(id);
    if (!sessionId) return Response.json({ error: "invalid id" }, { status: 400 });

    const body = (await req.json()) as { status?: FocusStatus; distractionNotes?: string };
    if (body.status !== "completed" && body.status !== "stopped") {
      return Response.json({ error: `status must be one of: ${FOCUS_STATUSES.filter((s) => s !== "active").join(", ")}` }, { status: 400 });
    }

    const result = await endFocusSession(userId, sessionId, { status: body.status, distractionNotes: body.distractionNotes });
    if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
    return Response.json({ ok: true, actualMinutes: result.actualMinutes });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
