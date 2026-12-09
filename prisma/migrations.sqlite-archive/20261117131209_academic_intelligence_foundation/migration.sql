-- AlterTable
ALTER TABLE "Chapter" ADD COLUMN "learningObjective" TEXT;
ALTER TABLE "Chapter" ADD COLUMN "unit" TEXT;

-- CreateTable
CREATE TABLE "Topic" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "chapterId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "learningObjective" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    CONSTRAINT "Topic_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SyllabusUpload" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "extractedText" TEXT,
    "status" TEXT NOT NULL DEFAULT 'needs_review',
    "parseNotes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "appliedAt" DATETIME
);

-- CreateTable
CREATE TABLE "PendingResultExtraction" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fileName" TEXT NOT NULL,
    "rawExtractedText" TEXT,
    "parsedJson" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending_review',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Settings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "userName" TEXT,
    "voiceEnabled" BOOLEAN NOT NULL DEFAULT true,
    "autoGreeting" BOOLEAN NOT NULL DEFAULT true,
    "preferredVoice" TEXT,
    "speechRate" REAL NOT NULL DEFAULT 1,
    "speechVolume" REAL NOT NULL DEFAULT 1,
    "speechLang" TEXT NOT NULL DEFAULT 'en-US',
    "theme" TEXT NOT NULL DEFAULT 'system',
    "galaxyIntensity" TEXT NOT NULL DEFAULT 'medium',
    "latitude" REAL,
    "longitude" REAL,
    "locationLabel" TEXT,
    "whatsappDiscoverySummary" BOOLEAN NOT NULL DEFAULT false,
    "discoverySummaryTime" TEXT NOT NULL DEFAULT '08:00',
    "updatedAt" DATETIME NOT NULL,
    "grade" TEXT,
    "curriculum" TEXT,
    "examSystem" TEXT,
    "academicYear" TEXT,
    "targetExam" TEXT,
    "academicOnboardingStep" TEXT,
    "academicOnboarded" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "new_Settings" ("autoGreeting", "discoverySummaryTime", "galaxyIntensity", "id", "latitude", "locationLabel", "longitude", "preferredVoice", "speechLang", "speechRate", "speechVolume", "theme", "updatedAt", "userName", "voiceEnabled", "whatsappDiscoverySummary") SELECT "autoGreeting", "discoverySummaryTime", "galaxyIntensity", "id", "latitude", "locationLabel", "longitude", "preferredVoice", "speechLang", "speechRate", "speechVolume", "theme", "updatedAt", "userName", "voiceEnabled", "whatsappDiscoverySummary" FROM "Settings";
DROP TABLE "Settings";
ALTER TABLE "new_Settings" RENAME TO "Settings";
CREATE TABLE "new_Subject" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "difficulty" TEXT,
    "priorityToImprove" BOOLEAN NOT NULL DEFAULT false,
    "targetScore" REAL,
    "targetGrade" TEXT,
    "confirmed" BOOLEAN NOT NULL DEFAULT true
);
INSERT INTO "new_Subject" ("id", "name") SELECT "id", "name" FROM "Subject";
DROP TABLE "Subject";
ALTER TABLE "new_Subject" RENAME TO "Subject";
CREATE UNIQUE INDEX "Subject_name_key" ON "Subject"("name");
CREATE TABLE "new_TestScore" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "subjectId" INTEGER NOT NULL,
    "chapterId" INTEGER,
    "score" REAL NOT NULL,
    "maxScore" REAL NOT NULL,
    "label" TEXT,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "examType" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "verified" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "TestScore_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TestScore_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_TestScore" ("chapterId", "date", "id", "label", "maxScore", "score", "subjectId") SELECT "chapterId", "date", "id", "label", "maxScore", "score", "subjectId" FROM "TestScore";
DROP TABLE "TestScore";
ALTER TABLE "new_TestScore" RENAME TO "TestScore";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Topic_chapterId_name_key" ON "Topic"("chapterId", "name");
