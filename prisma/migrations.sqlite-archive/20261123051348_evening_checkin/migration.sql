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
    "enabledReminderCategories" TEXT NOT NULL DEFAULT '',
    "celebrationsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "planningSkippedDate" TEXT,
    "eveningCheckInEnabled" BOOLEAN NOT NULL DEFAULT true,
    "eveningCheckInTime" TEXT NOT NULL DEFAULT '19:00',
    "eveningCheckInDoneDate" TEXT,
    "eveningCheckInSkippedDate" TEXT,
    "updatedAt" DATETIME NOT NULL,
    "grade" TEXT,
    "curriculum" TEXT,
    "examSystem" TEXT,
    "academicYear" TEXT,
    "targetExam" TEXT,
    "academicOnboardingStep" TEXT,
    "academicOnboarded" BOOLEAN NOT NULL DEFAULT false,
    "schoolName" TEXT,
    "schoolLocation" TEXT,
    "schoolWebsite" TEXT,
    "schoolCalendarNotes" TEXT,
    "schoolWorkingDays" TEXT,
    "schoolExamScheduleNotes" TEXT,
    "mediumOfInstruction" TEXT,
    "classSection" TEXT
);
INSERT INTO "new_Settings" ("academicOnboarded", "academicOnboardingStep", "academicYear", "autoGreeting", "celebrationsEnabled", "classSection", "curriculum", "discoverySummaryTime", "enabledReminderCategories", "examSystem", "galaxyIntensity", "grade", "id", "latitude", "locationLabel", "longitude", "mediumOfInstruction", "planningSkippedDate", "preferredVoice", "schoolCalendarNotes", "schoolExamScheduleNotes", "schoolLocation", "schoolName", "schoolWebsite", "schoolWorkingDays", "speechLang", "speechRate", "speechVolume", "targetExam", "theme", "updatedAt", "userName", "voiceEnabled", "whatsappDiscoverySummary") SELECT "academicOnboarded", "academicOnboardingStep", "academicYear", "autoGreeting", "celebrationsEnabled", "classSection", "curriculum", "discoverySummaryTime", "enabledReminderCategories", "examSystem", "galaxyIntensity", "grade", "id", "latitude", "locationLabel", "longitude", "mediumOfInstruction", "planningSkippedDate", "preferredVoice", "schoolCalendarNotes", "schoolExamScheduleNotes", "schoolLocation", "schoolName", "schoolWebsite", "schoolWorkingDays", "speechLang", "speechRate", "speechVolume", "targetExam", "theme", "updatedAt", "userName", "voiceEnabled", "whatsappDiscoverySummary" FROM "Settings";
DROP TABLE "Settings";
ALTER TABLE "new_Settings" RENAME TO "Settings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
