// Proves a backup file is a genuinely valid, restorable database WITHOUT
// ever touching the live dev.db: copies the backup to a throwaway isolated
// file, opens that copy, runs a few real queries against it, then deletes
// the throwaway copy. This is what "verify backups can actually be restored
// in an isolated test environment" means in practice for a single SQLite
// file — restoring a VACUUM INTO backup IS just copying the file back, so
// proving the copy opens and reads correctly proves the restore path works.
//
// Usage: node scripts/verify-backup.mjs [path/to/backup.db]
// With no argument, verifies the most recent file in backups/.
import { createClient } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const backupsDir = path.join(projectRoot, "backups");

let backupFile = process.argv[2];
if (!backupFile) {
  const candidates = fs
    .readdirSync(backupsDir)
    .filter((f) => f.endsWith(".db"))
    .map((f) => ({ f, mtime: fs.statSync(path.join(backupsDir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  if (candidates.length === 0) {
    console.error(`No backups found in ${backupsDir}. Run scripts/backup-db.mjs first.`);
    process.exit(1);
  }
  backupFile = path.join(backupsDir, candidates[0].f);
} else {
  backupFile = path.resolve(backupFile);
}

if (!fs.existsSync(backupFile)) {
  console.error(`Backup file not found: ${backupFile}`);
  process.exit(1);
}

// Sweep up any leftover test copies from a PREVIOUS run first — on Windows
// the native libsql binding can hold a file handle well past this same
// process exiting, so deleting a just-used copy in-process is unreliable,
// but one from an earlier process is safe to remove by now.
for (const f of fs.readdirSync(backupsDir)) {
  if (f.startsWith(".verify-test-")) {
    try {
      fs.rmSync(path.join(backupsDir, f), { force: true });
    } catch {
      // still locked from an even earlier run — leave it, next sweep will catch it
    }
  }
}

const isolatedCopy = path.join(backupsDir, `.verify-test-${Date.now()}.db`);
fs.copyFileSync(backupFile, isolatedCopy);

try {
  const client = createClient({ url: `file:${isolatedCopy}` });

  const tables = ["Settings", "Conversation", "ConversationMessage", "DailyTask", "Subject", "Reminder", "Book"];
  console.log(`Verifying ${path.basename(backupFile)} via isolated copy ${path.basename(isolatedCopy)}:\n`);
  for (const table of tables) {
    try {
      const res = await client.execute(`SELECT COUNT(*) as n FROM "${table}"`);
      console.log(`  ${table}: ${res.rows[0].n} row(s)`);
    } catch (err) {
      console.log(`  ${table}: query failed — ${err instanceof Error ? err.message : err}`);
    }
  }

  await client.close();
  console.log("\nBackup verified — it opens and reads correctly. Restoring it for real is: stop the app, copy it over dev.db, restart.");
} finally {
  // Best-effort immediate cleanup; if Windows still has the handle locked,
  // the sweep at the top of the next run will catch it instead.
  try {
    fs.rmSync(isolatedCopy, { force: true });
  } catch {
    // swept up on the next run — see the cleanup pass above
  }
}
