import { getMistakes } from "@/lib/mistakes";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const subjectId = searchParams.get("subjectId");
    const status = searchParams.get("status");
    const mistakes = await getMistakes(userId, {
      subjectId: subjectId ? Number(subjectId) : undefined,
      status: status === "resolved" ? "resolved" : status === "unresolved" ? "unresolved" : undefined,
    });
    return Response.json(mistakes);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
