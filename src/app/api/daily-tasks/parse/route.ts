import { extractDailyTasks } from "@/lib/ollama";
import { heuristicSplitTasks } from "@/lib/dailyPlanning";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

/**
 * Turns free-text planning input into a structured task list for the user to
 * review before anything is saved. Tries the local AI parser first; if it's
 * unavailable or returns nothing usable, falls back to a plain heuristic
 * split (each line/sentence becomes a task title, medium priority, no
 * guessed duration) — a real, reliable manual result, never a fake AI one.
 */
export async function POST(req: Request) {
  try {
    await requireUserId();
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }

  const body = (await req.json()) as { text?: string };
  const text = body.text?.trim();
  if (!text) return Response.json({ error: "text is required" }, { status: 400 });

  const aiResult = await extractDailyTasks(text);
  if (aiResult) {
    return Response.json({ tasks: aiResult, source: "ai" });
  }

  const titles = heuristicSplitTasks(text);
  return Response.json({
    tasks: titles.map((title) => ({ title, category: "other" as const, priority: "medium" as const })),
    source: "manual",
  });
}
