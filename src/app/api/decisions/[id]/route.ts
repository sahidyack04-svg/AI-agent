import { getDecisionDetails, updateDecision } from "@/lib/decisions";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const decisionId = Number(id);
    if (!decisionId) return Response.json({ error: "invalid id" }, { status: 400 });

    const decision = await getDecisionDetails(userId, decisionId);
    if (!decision) return Response.json({ error: "Decision not found" }, { status: 404 });
    return Response.json({ decision });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const decisionId = Number(id);
    if (!decisionId) return Response.json({ error: "invalid id" }, { status: 400 });

    const body = (await req.json()) as { finalChoice?: string; missingInfo?: string; recommendation?: string };
    const result = await updateDecision(userId, decisionId, body);
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ decision: result.decision });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
