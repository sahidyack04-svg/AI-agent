import { computeProgress } from "@/lib/progress";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const num = (key: string) => {
      const v = searchParams.get(key);
      return v ? Number(v) : undefined;
    };
    const date = (key: string) => {
      const v = searchParams.get(key);
      return v ? new Date(v) : undefined;
    };
    const kindParam = searchParams.get("kind");

    const payload = await computeProgress(userId, {
      subjectId: num("subjectId"),
      termId: num("termId"),
      chapterId: num("chapterId"),
      topicId: num("topicId"),
      from: date("from"),
      to: date("to"),
      kind: kindParam === "diagnostic" || kindParam === "practice" ? kindParam : undefined,
    });

    return Response.json(payload);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
