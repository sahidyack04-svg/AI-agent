import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { executeRealtimeTool } from "@/lib/realtimeToolRelay";

/**
 * Relay endpoint the browser calls when the Gemini Live session (which it
 * holds directly, for latency) emits a function call. This is the ONLY
 * place a realtime tool call actually executes — requireUserId() resolves
 * the real account from the session cookie; the request body can never
 * substitute its own identity.
 */
export async function POST(req: Request) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }

  let body: { toolName?: string; args?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }

  if (!body.toolName || typeof body.toolName !== "string") {
    return Response.json({ ok: false, error: "toolName is required." }, { status: 400 });
  }

  const result = await executeRealtimeTool(userId, body.toolName, body.args);
  return Response.json(result);
}
