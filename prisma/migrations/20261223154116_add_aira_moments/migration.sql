-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "celebrationSoundEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "momentsEnabled" BOOLEAN NOT NULL DEFAULT true;
