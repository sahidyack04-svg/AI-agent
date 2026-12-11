import { createDecision, getDecisions } from "@/lib/decisions";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const decisions = await getDecisions(userId, status === "open" || status === "decided" ? status : undefined);
    return Response.json({ decisions });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { question?: string; options?: string[]; prioritiesConsidered?: string; recommendation?: string; missingInfo?: string };
    const question = body.question?.trim();
    if (!question) return Response.json({ error: "question is required" }, { status: 400 });

    const decision = await createDecision(userId, { question, options: body.options ?? [], prioritiesConsidered: body.prioritiesConsidered, recommendation: body.recommendation, missingInfo: body.missingInfo });
    return Response.json({ decision });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
