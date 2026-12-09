import { prisma } from "@/lib/db";
import { generateAssessmentQuestions, verifyCalculation, type AssessmentQuestionType, type GeneratedQuestion } from "@/lib/ollama";
import { evaluateFormula } from "@/lib/mathVerify";

const VERIFICATION_TOLERANCE = 0.05; // 5% relative tolerance between the model's claim and the deterministic result

type VerifiedQuestion = GeneratedQuestion & { verified: boolean | null; verificationNote: string | null };

/**
 * For "calculation" questions only (other types aren't reliably formula-reducible —
 * a deliberate, stated scope limit, not a silent gap). Runs a second, independent model
 * call to reconstruct the formula/inputs, checks it deterministically, and corrects the
 * stored answer when the deterministic result disagrees with the model's claim.
 */
async function verifyCalculationQuestions(questions: GeneratedQuestion[]): Promise<VerifiedQuestion[]> {
  return Promise.all(
    questions.map(async (q): Promise<VerifiedQuestion> => {
      if (q.type !== "calculation") return { ...q, verified: null, verificationNote: null };

      const verification = await verifyCalculation({ prompt: q.prompt, claimedAnswer: q.correctAnswer }).catch(() => null);
      if (!verification) {
        return { ...q, verified: false, verificationNote: "Could not verify deterministically." };
      }

      const computed = evaluateFormula(verification.formula, verification.givens);
      const claimedNumber = Number(q.correctAnswer.replace(/[^0-9.-]/g, ""));
      if (computed === null) {
        return { ...q, verified: false, verificationNote: "Could not verify deterministically." };
      }

      const unit = verification.unit ?? q.correctAnswer.replace(/[0-9.\s-]/g, "");
      const formatted = `${Number(computed.toFixed(4))}${unit ? unit : ""}`;

      if (!Number.isFinite(claimedNumber) || Math.abs(computed - claimedNumber) > Math.abs(computed) * VERIFICATION_TOLERANCE + 1e-9) {
        return {
          ...q,
          correctAnswer: formatted,
          verified: false,
          verificationNote: `Model stated "${q.correctAnswer}" but the formula ${verification.formula} evaluates to ${formatted} — corrected.`,
        };
      }

      return { ...q, correctAnswer: formatted, verified: true, verificationNote: `Confirmed via ${verification.formula}.` };
    }),
  );
}

const DIFFICULTIES = ["basic", "application", "exam", "mixed"] as const;

function suggestDifficulty(accuracy: number | null, attempts: number): string {
  if (attempts < 2 || accuracy === null) return "basic";
  if (accuracy < 0.4) return "basic";
  if (accuracy < 0.8) return "application";
  return "exam";
}

export type GenerateAssessmentOpts = {
  subjectId: number;
  chapterId?: number | null;
  topicId?: number | null;
  kind?: "diagnostic" | "practice";
  difficulty?: string;
  count?: number;
};

export type GeneratedAssessment = {
  id: number;
  subjectId: number;
  chapterId: number | null;
  topicId: number | null;
  kind: string;
  difficulty: string | null;
  status: string;
  createdAt: Date;
  questions: {
    id: number;
    type: string;
    prompt: string;
    options: string | null;
    correctAnswer: string | null;
    maxScore: number;
    order: number;
    verified: boolean | null;
    verificationNote: string | null;
  }[];
};

export type GenerateAssessmentResult =
  | { ok: true; subjectName: string; assessment: GeneratedAssessment }
  | { ok: false; error: string; status: number };

/**
 * Shared by POST /api/assessments and the generate_practice_questions AI tool
 * so chat-driven and dashboard-driven assessment creation go through the
 * exact same generation, verification, and ownership-checking code — one
 * implementation, not two that could quietly drift apart.
 */
export async function generateAssessmentForUser(userId: string, opts: GenerateAssessmentOpts): Promise<GenerateAssessmentResult> {
  if (!opts.subjectId) return { ok: false, error: "subjectId is required", status: 400 };

  const subject = await prisma.subject.findFirst({
    where: { id: opts.subjectId, userId },
    include: { chapters: { include: { topics: true } } },
  });
  if (!subject) return { ok: false, error: "Subject not found", status: 404 };
  if (subject.chapters.length === 0) {
    return {
      ok: false,
      error: "This subject has no saved syllabus yet — add chapters/topics first so AIRA doesn't have to guess.",
      status: 422,
    };
  }

  const chapter = opts.chapterId ? subject.chapters.find((c) => c.id === opts.chapterId) : null;
  if (opts.chapterId && !chapter) return { ok: false, error: "Chapter not found on this subject", status: 404 };
  const topic = opts.topicId && chapter ? chapter.topics.find((t) => t.id === opts.topicId) : null;
  if (opts.topicId && !topic) return { ok: false, error: "Topic not found on this chapter", status: 404 };

  const scopeLabel = topic
    ? `${chapter!.name} — ${topic.name}`
    : chapter
      ? chapter.name
      : `all saved chapters: ${subject.chapters.map((c) => c.name).join(", ")}`;

  const objectives = topic
    ? [topic.learningObjective].filter((o): o is string => !!o)
    : chapter
      ? [chapter.learningObjective, ...chapter.topics.map((t) => t.learningObjective)].filter((o): o is string => !!o)
      : [];

  const kind = opts.kind === "practice" ? "practice" : "diagnostic";

  let difficulty = opts.difficulty && DIFFICULTIES.includes(opts.difficulty as never) ? opts.difficulty : undefined;
  if (!difficulty) {
    if (kind === "practice") {
      const scopeId = topic?.id ?? chapter?.id;
      const priorQuestions = await prisma.assessmentQuestion.findMany({
        where: topic
          ? { userId, topicId: topic.id, answeredAt: { not: null } }
          : scopeId
            ? { userId, chapterId: scopeId, answeredAt: { not: null } }
            : { userId },
        orderBy: { answeredAt: "desc" },
        take: 10,
      });
      const attempts = priorQuestions.length;
      const correct = priorQuestions.filter((q) => q.isCorrect).length;
      difficulty = suggestDifficulty(attempts > 0 ? correct / attempts : null, attempts);
    } else {
      difficulty = "mixed";
    }
  }

  const excludePrompts = (
    await prisma.assessmentQuestion.findMany({
      where: {
        userId,
        assessment: { subjectId: subject.id, ...(chapter ? { chapterId: chapter.id } : {}), ...(topic ? { topicId: topic.id } : {}) },
      },
      select: { prompt: true },
      orderBy: { createdAt: "desc" },
      take: 30,
    })
  ).map((q) => q.prompt);

  const count = Math.min(10, Math.max(1, opts.count ?? 5));

  const genArgs = { subjectName: subject.name, scopeLabel, objectives, difficulty, count, excludePrompts };
  // The 3B model sometimes fails outright on the first attempt (malformed/empty tool call,
  // or a genuine network/timeout error) — one silent retry measurably improves odds without
  // pretending it's guaranteed to succeed.
  const generated = (await generateAssessmentQuestions(genArgs).catch(() => null)) ?? (await generateAssessmentQuestions(genArgs).catch(() => null));

  if (!generated) {
    return {
      ok: false,
      error: "Couldn't generate questions from this scope right now. Try a narrower chapter/topic, or try again.",
      status: 422,
    };
  }

  const verified = await verifyCalculationQuestions(generated);

  const assessment = await prisma.assessment.create({
    data: {
      userId,
      kind,
      subjectId: subject.id,
      chapterId: chapter?.id ?? null,
      topicId: topic?.id ?? null,
      difficulty,
      questions: {
        create: verified.map((q, i) => ({
          userId,
          type: q.type as AssessmentQuestionType,
          prompt: q.prompt,
          options: q.options ? JSON.stringify(q.options) : null,
          correctAnswer: q.correctAnswer,
          maxScore: q.maxScore,
          order: i,
          chapterId: chapter?.id ?? null,
          topicId: topic?.id ?? null,
          verified: q.verified,
          verificationNote: q.verificationNote,
        })),
      },
    },
    include: { questions: { orderBy: { order: "asc" } } },
  });

  return { ok: true, subjectName: subject.name, assessment };
}
