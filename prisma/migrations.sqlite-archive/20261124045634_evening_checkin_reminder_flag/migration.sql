-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Reminder" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "text" TEXT NOT NULL,
    "dueAt" DATETIME NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "channel" TEXT NOT NULL DEFAULT 'app',
    "repeat" TEXT NOT NULL DEFAULT 'once',
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "lastAttemptAt" DATETIME,
    "lastError" TEXT,
    "whatsappMsgId" TEXT,
    "deliveryStatus" TEXT,
    "deliveryError" TEXT,
    "deliveredAt" DATETIME,
    "readAt" DATETIME,
    "isDiscoveryDigest" BOOLEAN NOT NULL DEFAULT false,
    "isEveningCheckIn" BOOLEAN NOT NULL DEFAULT false,
    "category" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Reminder" ("category", "channel", "createdAt", "deliveredAt", "deliveryError", "deliveryStatus", "done", "dueAt", "id", "isDiscoveryDigest", "lastAttemptAt", "lastError", "readAt", "repeat", "retryCount", "status", "text", "whatsappMsgId") SELECT "category", "channel", "createdAt", "deliveredAt", "deliveryError", "deliveryStatus", "done", "dueAt", "id", "isDiscoveryDigest", "lastAttemptAt", "lastError", "readAt", "repeat", "retryCount", "status", "text", "whatsappMsgId" FROM "Reminder";
DROP TABLE "Reminder";
ALTER TABLE "new_Reminder" RENAME TO "Reminder";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
