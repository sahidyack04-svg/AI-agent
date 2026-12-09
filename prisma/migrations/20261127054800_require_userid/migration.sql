-- AlterTable
ALTER TABLE "Assessment" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "AssessmentQuestion" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Attachment" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Book" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Chapter" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Conversation" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "ConversationMessage" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "DailyTask" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "DiscoveryItem" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Goal" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Interest" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "MemoryEntry" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Milestone" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Mistake" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "PendingResultExtraction" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "ReadingSession" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Reminder" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Settings" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "StudyGoal" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "StudyLog" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "StudyPlanItem" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Subject" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "SyllabusUpload" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Term" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "TestScore" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "TimetableEntry" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Topic" ALTER COLUMN "userId" SET NOT NULL;

