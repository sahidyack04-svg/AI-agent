-- AlterTable
ALTER TABLE "Settings" ADD COLUMN "classSection" TEXT;
ALTER TABLE "Settings" ADD COLUMN "mediumOfInstruction" TEXT;
ALTER TABLE "Settings" ADD COLUMN "schoolCalendarNotes" TEXT;
ALTER TABLE "Settings" ADD COLUMN "schoolExamScheduleNotes" TEXT;
ALTER TABLE "Settings" ADD COLUMN "schoolLocation" TEXT;
ALTER TABLE "Settings" ADD COLUMN "schoolName" TEXT;
ALTER TABLE "Settings" ADD COLUMN "schoolWebsite" TEXT;
ALTER TABLE "Settings" ADD COLUMN "schoolWorkingDays" TEXT;

-- AlterTable
ALTER TABLE "Subject" ADD COLUMN "code" TEXT;
ALTER TABLE "Subject" ADD COLUMN "examDate" DATETIME;
ALTER TABLE "Subject" ADD COLUMN "examDurationMinutes" INTEGER;
ALTER TABLE "Subject" ADD COLUMN "examInternalMarks" REAL;
ALTER TABLE "Subject" ADD COLUMN "examMaxMarks" REAL;
ALTER TABLE "Subject" ADD COLUMN "examMcqMarks" REAL;
ALTER TABLE "Subject" ADD COLUMN "examPracticalMarks" REAL;
ALTER TABLE "Subject" ADD COLUMN "examStructureType" TEXT;
ALTER TABLE "Subject" ADD COLUMN "examTheoryMarks" REAL;
ALTER TABLE "Subject" ADD COLUMN "examWrittenMarks" REAL;
ALTER TABLE "Subject" ADD COLUMN "subjectType" TEXT;
ALTER TABLE "Subject" ADD COLUMN "teacherName" TEXT;
ALTER TABLE "Subject" ADD COLUMN "textbook" TEXT;

-- CreateTable
CREATE TABLE "Term" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "startDate" DATETIME,
    "endDate" DATETIME,
    "examDate" DATETIME,
    "syllabusCoverage" TEXT,
    "status" TEXT NOT NULL DEFAULT 'upcoming',
    "order" INTEGER NOT NULL DEFAULT 0
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Chapter" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "subjectId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "order" INTEGER NOT NULL DEFAULT 0,
    "unit" TEXT,
    "learningObjective" TEXT,
    "number" INTEGER,
    "estimatedStudyMinutes" INTEGER,
    "textbookReference" TEXT,
    "termId" INTEGER,
    CONSTRAINT "Chapter_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Chapter_termId_fkey" FOREIGN KEY ("termId") REFERENCES "Term" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Chapter" ("id", "learningObjective", "name", "order", "status", "subjectId", "unit") SELECT "id", "learningObjective", "name", "order", "status", "subjectId", "unit" FROM "Chapter";
DROP TABLE "Chapter";
ALTER TABLE "new_Chapter" RENAME TO "Chapter";
CREATE UNIQUE INDEX "Chapter_subjectId_name_key" ON "Chapter"("subjectId", "name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Term_name_key" ON "Term"("name");
