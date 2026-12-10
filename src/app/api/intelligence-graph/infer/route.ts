import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { inferLinks } from "@/lib/intelligenceGraph";

// Refreshes this user's ai_inferred connections from a deterministic
// word-match pass over their own goals/subjects/memories/interests — never
// calls an AI model. Safe to call repeatedly (e.g. after editing a goal):
// rejected suggestions stay rejected, confirmed ones are untouched.
export async function POST() {
  try {
    const userId = await requireUserId();
    const result = await inferLinks(userId);
    return Response.json(result);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
