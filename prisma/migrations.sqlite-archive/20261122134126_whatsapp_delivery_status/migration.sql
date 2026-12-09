-- AlterTable
ALTER TABLE "Reminder" ADD COLUMN "deliveredAt" DATETIME;
ALTER TABLE "Reminder" ADD COLUMN "deliveryError" TEXT;
ALTER TABLE "Reminder" ADD COLUMN "deliveryStatus" TEXT;
ALTER TABLE "Reminder" ADD COLUMN "readAt" DATETIME;
