import { prisma } from "@/lib/db";
import {
  generateRightTriangleQuestion,
  generateVectorAdditionQuestion,
  generateDataInterpretationQuestion,
  generateLabelingQuestion,
  type DiagramKind,
} from "@/lib/diagram";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

const KINDS = ["right_triangle", "vector_addition", "bar_chart", "label_plant_cell", "label_water_cycle"] as const;

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { subjectId: number; kind: DiagramKind };
    if (!body.subjectId || !KINDS.includes(body.kind)) {
      return Response.json({ error: "subjectId and a valid kind are required" }, { status: 400 });
    }

    const subject = await prisma.subject.findFirst({ where: { id: body.subjectId, userId } });
    if (!subject) return Response.json({ error: "Subject not found" }, { status: 404 });

    const generated =
      body.kind === "right_triangle"
        ? generateRightTriangleQuestion()
        : body.kind === "vector_addition"
          ? generateVectorAdditionQuestion()
          : body.kind === "label_plant_cell"
            ? generateLabelingQuestion("plant_cell")
            : body.kind === "label_water_cycle"
              ? generateLabelingQuestion("water_cycle")
              : await generateDataInterpretationQuestion(userId, body.subjectId);

    if (!generated) {
      return Response.json(
        { error: "Not enough real saved test scores for this subject yet to build a data-interpretation chart — add at least 2 test scores first." },
        { status: 422 },
      );
    }

    const assessment = await prisma.assessment.create({
      data: {
        userId,
        kind: "practice",
        subjectId: subject.id,
        difficulty: "basic",
        questions: {
          create: [
            {
              userId,
              type: "diagram_label",
              prompt: generated.prompt,
              diagramSpec: JSON.stringify(generated.diagramSpec),
              correctAnswer: generated.correctAnswer,
              maxScore: generated.maxScore,
              order: 0,
              verified: true,
              verificationNote: "Deterministically generated and graded — not an AI judgment call.",
            },
          ],
        },
      },
      include: { questions: true },
    });

    return Response.json({
      ...assessment,
      questions: assessment.questions.map((q) => ({
        ...q,
        correctAnswer: null,
        options: q.options ? JSON.parse(q.options) : null,
        diagramSpec: q.diagramSpec ? JSON.parse(q.diagramSpec) : null,
      })),
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
