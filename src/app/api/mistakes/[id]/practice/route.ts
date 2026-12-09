import { getMistakeById } from "@/lib/mistakes";
import { generateAssessmentForUser } from "@/lib/assessmentGeneration";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

/** Generates a fresh practice assessment scoped to this mistake's subject/topic
 * so the student can try similar questions again — reuses the exact same
 * generation+verification pipeline as the Practice Centre, never a special case. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);
    const mistake = await getMistakeById(userId, id);
    if (!mistake) return Response.json({ error: "Not found" }, { status: 404 });

    const result = await generateAssessmentForUser(userId, {
      subjectId: mistake.subjectId,
      topicId: mistake.topicId ?? undefined,
      kind: "practice",
      count: 5,
    });
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });

    return Response.json({
      ...result.assessment,
      questions: result.assessment.questions.map((q) => ({ ...q, correctAnswer: null, options: q.options ? JSON.parse(q.options) : null })),
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
