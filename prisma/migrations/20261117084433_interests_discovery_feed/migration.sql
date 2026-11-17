-- CreateTable
CREATE TABLE "Interest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "label" TEXT NOT NULL,
    "isCustom" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "DiscoveryItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "interestLabel" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "publishedAt" DATETIME,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "saved" BOOLEAN NOT NULL DEFAULT false,
    "dismissed" BOOLEAN NOT NULL DEFAULT false,
    "notInterested" BOOLEAN NOT NULL DEFAULT false
);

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
    "isDiscoveryDigest" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Reminder" ("channel", "createdAt", "done", "dueAt", "id", "lastAttemptAt", "lastError", "repeat", "retryCount", "status", "text", "whatsappMsgId") SELECT "channel", "createdAt", "done", "dueAt", "id", "lastAttemptAt", "lastError", "repeat", "retryCount", "status", "text", "whatsappMsgId" FROM "Reminder";
DROP TABLE "Reminder";
ALTER TABLE "new_Reminder" RENAME TO "Reminder";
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
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Settings" ("autoGreeting", "galaxyIntensity", "id", "latitude", "locationLabel", "longitude", "preferredVoice", "speechLang", "speechRate", "speechVolume", "theme", "updatedAt", "userName", "voiceEnabled") SELECT "autoGreeting", "galaxyIntensity", "id", "latitude", "locationLabel", "longitude", "preferredVoice", "speechLang", "speechRate", "speechVolume", "theme", "updatedAt", "userName", "voiceEnabled" FROM "Settings";
DROP TABLE "Settings";
ALTER TABLE "new_Settings" RENAME TO "Settings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Interest_label_key" ON "Interest"("label");

-- CreateIndex
CREATE UNIQUE INDEX "DiscoveryItem_url_key" ON "DiscoveryItem"("url");
