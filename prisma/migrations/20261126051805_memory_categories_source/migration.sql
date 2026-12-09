-- AlterTable
ALTER TABLE "MemoryEntry" ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'other',
ADD COLUMN     "confidence" DOUBLE PRECISION,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'user_explicit';
