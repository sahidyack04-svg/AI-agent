import { respondToSuggestion } from "@/lib/suggestedActions";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const suggestionId = Number(id);
    if (!suggestionId) return Response.json({ error: "invalid id" }, { status: 400 });

    const body = (await req.json()) as { status?: "accepted" | "dismissed" };
    if (body.status !== "accepted" && body.status !== "dismissed") {
      return Response.json({ error: "status must be 'accepted' or 'dismissed'" }, { status: 400 });
    }

    const ok = await respondToSuggestion(userId, suggestionId, body.status);
    if (!ok) return Response.json({ error: "Suggestion not found" }, { status: 404 });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
