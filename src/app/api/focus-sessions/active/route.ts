import { getActiveFocusSession } from "@/lib/focusSessions";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    const session = await getActiveFocusSession(userId);
    return Response.json({ session });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
