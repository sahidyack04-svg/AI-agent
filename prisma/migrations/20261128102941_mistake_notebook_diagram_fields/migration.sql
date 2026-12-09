-- AlterTable
ALTER TABLE "AssessmentQuestion" ADD COLUMN     "diagramSpec" TEXT;

-- AlterTable
ALTER TABLE "Mistake" ADD COLUMN     "notes" TEXT,
ADD COLUMN     "occurrences" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "reviewed" BOOLEAN NOT NULL DEFAULT false;
