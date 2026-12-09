// Restores a backup OVER the live database. This overwrites your current
// dev.db — run scripts/verify-backup.mjs first if you just want to confirm a
// backup is valid without touching anything real.
//
// Usage: node scripts/restore-db.mjs path/to/backup.db --confirm-restore-to-live
//
// Stop the dev server before running this — SQLite file replacement while
// another process holds it open can corrupt the live file.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

loadEnv();

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const backupArg = process.argv[2];
const confirmed = process.argv.includes("--confirm-restore-to-live");

if (!backupArg) {
  console.error("Usage: node scripts/restore-db.mjs <path/to/backup.db> --confirm-restore-to-live");
  process.exit(1);
}
if (!confirmed) {
  console.error(
    "Refusing to restore without --confirm-restore-to-live. This flag exists because this operation " +
      "OVERWRITES your current live database with the backup's contents — anything saved after the backup was taken is lost.",
  );
  process.exit(1);
}

const backupPath = path.resolve(backupArg);
if (!fs.existsSync(backupPath)) {
  console.error(`Backup file not found: ${backupPath}`);
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL ?? "file:./dev.db";
if (!databaseUrl.startsWith("file:")) {
  console.error(`DATABASE_URL ("${databaseUrl}") isn't a local file — restore it via your hosting provider's own tooling instead.`);
  process.exit(1);
}
const liveDbPath = path.resolve(projectRoot, databaseUrl.replace(/^file:/, ""));

// Safety net: back up whatever is currently live before overwriting it, so a
// mistaken restore is itself recoverable.
if (fs.existsSync(liveDbPath)) {
  const preRestoreBackup = `${liveDbPath}.before-restore-${Date.now()}`;
  fs.copyFileSync(liveDbPath, preRestoreBackup);
  console.log(`Current live database saved to ${preRestoreBackup} first, just in case.`);
}

fs.copyFileSync(backupPath, liveDbPath);
console.log(`Restored ${backupPath} -> ${liveDbPath}. Restart the app for it to take effect.`);
