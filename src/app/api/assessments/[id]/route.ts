import { prisma } from "@/lib/db";
import { evaluateFreeTextAnswer } from "@/lib/ollama";
import { normalizeMistakeCategory, recordMistake, resolveMistakeForQuestion } from "@/lib/mistakes";
import { gradeDiagramAnswer } from "@/lib/diagram";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

function serializeQuestion(q: {
  id: number;
  type: string;
  prompt: string;
  options: string | null;
  diagramSpec?: string | null;
  correctAnswer: string | null;
  maxScore: number;
  order: number;
  studentAnswer: string | null;
  isCorrect: boolean | null;
  scoreAwarded: number | null;
  feedback: string | null;
  answeredAt: Date | null;
  verified: boolean | null;
  verificationNote: string | null;
}) {
  const answered = q.answeredAt !== null;
  return {
    ...q,
    options: q.options ? JSON.parse(q.options) : null,
    diagramSpec: q.diagramSpec ? JSON.parse(q.diagramSpec) : null,
    correctAnswer: answered ? q.correctAnswer : null, // never leak the answer before it's submitted
  };
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);
    const assessment = await prisma.assessment.findFirst({
      where: { id, userId },
      include: {
        subject: { select: { name: true } },
        chapter: { select: { name: true } },
        topic: { select: { name: true } },
        questions: { orderBy: { order: "asc" } },
      },
    });
    if (!assessment) return Response.json({ error: "Assessment not found" }, { status: 404 });
    return Response.json({ ...assessment, questions: assessment.questions.map(serializeQuestion) });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);
    const body = (await req.json()) as { questionId: number; studentAnswer: string };
    if (!body.questionId || typeof body.studentAnswer !== "string") {
      return Response.json({ error: "questionId and studentAnswer are required" }, { status: 400 });
    }

    const assessment = await prisma.assessment.findFirst({ where: { id, userId } });
    if (!assessment) return Response.json({ error: "Assessment not found" }, { status: 404 });
    if (assessment.status === "completed") {
      return Response.json({ error: "This assessment is already completed and can't be re-answered." }, { status: 409 });
    }

    const question = await prisma.assessmentQuestion.findFirst({ where: { id: body.questionId, userId } });
    if (!question || question.assessmentId !== id) {
      return Response.json({ error: "Question not found on this assessment" }, { status: 404 });
    }

    let isCorrect: boolean;
    let scoreAwarded: number;
    let feedback: string;
    let mistakeCategory: string | null = null;

    if (question.type === "mcq") {
      const normalize = (s: string) => s.trim().toLowerCase();
      isCorrect = normalize(body.studentAnswer) === normalize(question.correctAnswer ?? "");
      scoreAwarded = isCorrect ? question.maxScore : 0;
      feedback = isCorrect ? "Correct." : `Not quite — the correct answer is "${question.correctAnswer}".`;
      // MCQ is exact-match, graded in code — there's no model reasoning to infer
      // *why* it was wrong from, so it's categorized as "other" rather than
      // guessing a specific category with no evidence behind it.
      if (!isCorrect) mistakeCategory = "other";
    } else if (question.type === "diagram_label") {
      // Deterministically generated AND graded — the correct answer was
      // computed from the same numbers the diagram was drawn from, so exact
      // match is always reliable here, never an AI judgment call.
      isCorrect = gradeDiagramAnswer(question.correctAnswer ?? "", body.studentAnswer);
      scoreAwarded = isCorrect ? question.maxScore : 0;
      feedback = isCorrect ? "Correct." : `Not quite — the correct answer is "${question.correctAnswer}".`;
      if (!isCorrect) mistakeCategory = "other";
    } else {
      const evaluation = await evaluateFreeTextAnswer({
        prompt: question.prompt,
        correctAnswer: question.correctAnswer ?? "",
        studentAnswer: body.studentAnswer,
        maxScore: question.maxScore,
      }).catch(() => null);
      if (!evaluation) {
        return Response.json({ error: "Couldn't evaluate this answer right now. Try submitting again." }, { status: 422 });
      }
      ({ isCorrect, scoreAwarded, feedback } = evaluation);
      mistakeCategory = evaluation.mistakeCategory;
    }

    // Never award full marks against an unverified reference answer — this is the literal
    // Phase 4 bug (wrong reference answer, inconsistent grading) now guarded against.
    if (question.verified === false && isCorrect) {
      scoreAwarded = Math.min(scoreAwarded, question.maxScore / 2);
      feedback = `${feedback} (based on an unverified reference answer)`;
    }

    const updated = await prisma.assessmentQuestion.update({
      where: { id: question.id },
      data: { studentAnswer: body.studentAnswer, isCorrect, scoreAwarded, feedback, answeredAt: new Date() },
    });

    // Mistake Notebook: a wrong answer records/updates a Mistake row (deduped by
    // questionId — a retry on the same question updates the existing record
    // rather than creating a duplicate); a correct answer on retry resolves it.
    if (!isCorrect) {
      await recordMistake(userId, {
        questionId: question.id,
        subjectId: assessment.subjectId,
        topicId: question.topicId,
        studentAnswer: body.studentAnswer,
        expectedAnswer: question.correctAnswer,
        category: normalizeMistakeCategory(mistakeCategory),
        explanation: feedback,
      });
    } else {
      await resolveMistakeForQuestion(userId, question.id);
    }

    return Response.json(serializeQuestion(updated));
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
