-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "animationIntensity" TEXT NOT NULL DEFAULT 'medium',
ADD COLUMN     "festivalDecorationsEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "festivalRegion" TEXT,
ADD COLUMN     "manualSeasonalTheme" TEXT,
ADD COLUMN     "seasonalModeEnabled" BOOLEAN NOT NULL DEFAULT true;
