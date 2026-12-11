import { generateSuggestions, getPendingSuggestions } from "@/lib/suggestedActions";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET() {
  try {
    const userId = await requireUserId();
    await generateSuggestions(userId).catch(() => {}); // best-effort refresh; never block listing on a transient failure
    const suggestions = await getPendingSuggestions(userId);
    return Response.json({ suggestions });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
