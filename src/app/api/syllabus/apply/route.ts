import { prisma } from "@/lib/db";
import type { SyllabusStructure } from "@/lib/ollama";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { uploadId?: number; structure: SyllabusStructure };

    if (!body.structure || !Array.isArray(body.structure.subjects) || body.structure.subjects.length === 0) {
      return Response.json({ error: "No subjects to apply" }, { status: 400 });
    }

    for (const subject of body.structure.subjects) {
      if (!subject.name?.trim()) continue;

      const subjectRow = await prisma.subject.upsert({
        where: { userId_name: { userId, name: subject.name.trim() } },
        update: { confirmed: true },
        create: { userId, name: subject.name.trim(), confirmed: true },
      });

      for (const [chapterIndex, chapter] of (subject.chapters ?? []).entries()) {
        if (!chapter.name?.trim()) continue;

        const chapterRow = await prisma.chapter.upsert({
          where: { subjectId_name: { subjectId: subjectRow.id, name: chapter.name.trim() } },
          update: { unit: chapter.unit?.trim() || null },
          create: {
            userId,
            subjectId: subjectRow.id,
            name: chapter.name.trim(),
            unit: chapter.unit?.trim() || null,
            order: chapterIndex,
          },
        });

        for (const [topicIndex, topic] of (chapter.topics ?? []).entries()) {
          if (!topic.name?.trim()) continue;

          await prisma.topic.upsert({
            where: { chapterId_name: { chapterId: chapterRow.id, name: topic.name.trim() } },
            update: { learningObjective: topic.learningObjective?.trim() || null },
            create: {
              userId,
              chapterId: chapterRow.id,
              name: topic.name.trim(),
              learningObjective: topic.learningObjective?.trim() || null,
              order: topicIndex,
            },
          });
        }
      }
    }

    if (body.uploadId) {
      await prisma.syllabusUpload.updateMany({
        where: { id: body.uploadId, userId },
        data: { status: "applied", appliedAt: new Date() },
      }).catch(() => {});
    }

    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
