import { prisma } from "@/lib/db";
import type { SyllabusStructure } from "@/lib/ollama";

export type SyllabusDiff = {
  newSubjects: string[];
  addedChapters: { subject: string; chapter: string; unit?: string }[];
  addedTopics: { subject: string; chapter: string; topics: string[] }[];
  removedChapters: { subject: string; chapter: string }[];
};

/**
 * Diffs a freshly-extracted syllabus structure against what's already saved, so the
 * student can see exactly what changed before anything is applied. Purely informational
 * — removal is never auto-applied; the student removes chapters explicitly in the
 * Subjects tab if they choose to, which preserves any historical scores/assessments
 * tied to them (optional FK, not cascade-deleted).
 */
export async function diffSyllabusStructure(userId: string, structure: SyllabusStructure): Promise<SyllabusDiff> {
  const savedSubjects = await prisma.subject.findMany({ where: { userId }, include: { chapters: { include: { topics: true } } } });
  const savedByName = new Map(savedSubjects.map((s) => [s.name, s]));

  const diff: SyllabusDiff = { newSubjects: [], addedChapters: [], addedTopics: [], removedChapters: [] };

  for (const subject of structure.subjects) {
    const saved = savedByName.get(subject.name);
    if (!saved) {
      diff.newSubjects.push(subject.name);
      continue;
    }

    const savedChapterByName = new Map(saved.chapters.map((c) => [c.name, c]));
    const newChapterNames = new Set(subject.chapters.map((c) => c.name));

    for (const chapter of subject.chapters) {
      const savedChapter = savedChapterByName.get(chapter.name);
      if (!savedChapter) {
        diff.addedChapters.push({ subject: subject.name, chapter: chapter.name, unit: chapter.unit });
        continue;
      }
      const savedTopicNames = new Set(savedChapter.topics.map((t) => t.name));
      const newTopics = chapter.topics.map((t) => t.name).filter((name) => !savedTopicNames.has(name));
      if (newTopics.length > 0) {
        diff.addedTopics.push({ subject: subject.name, chapter: chapter.name, topics: newTopics });
      }
    }

    for (const savedChapter of saved.chapters) {
      if (!newChapterNames.has(savedChapter.name)) {
        diff.removedChapters.push({ subject: subject.name, chapter: savedChapter.name });
      }
    }
  }

  return diff;
}
