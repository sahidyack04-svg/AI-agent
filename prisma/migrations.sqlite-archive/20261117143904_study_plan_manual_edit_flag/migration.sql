-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_StudyPlanItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "subjectId" INTEGER NOT NULL,
    "chapterId" INTEGER,
    "topicId" INTEGER,
    "learningObjective" TEXT,
    "recommendedActivity" TEXT NOT NULL,
    "estimatedMinutes" INTEGER NOT NULL,
    "priority" TEXT NOT NULL,
    "scheduledDate" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "generatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    "manuallyEdited" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "StudyPlanItem_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StudyPlanItem_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "StudyPlanItem_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_StudyPlanItem" ("chapterId", "completedAt", "estimatedMinutes", "generatedAt", "id", "learningObjective", "priority", "recommendedActivity", "scheduledDate", "status", "subjectId", "topicId") SELECT "chapterId", "completedAt", "estimatedMinutes", "generatedAt", "id", "learningObjective", "priority", "recommendedActivity", "scheduledDate", "status", "subjectId", "topicId" FROM "StudyPlanItem";
DROP TABLE "StudyPlanItem";
ALTER TABLE "new_StudyPlanItem" RENAME TO "StudyPlanItem";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
