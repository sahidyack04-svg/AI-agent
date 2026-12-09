import { checkAndSendDueReminders } from "@/lib/reminderScheduler";

/**
 * The actual send/claim/retry logic already lives in reminderScheduler.ts and
 * is already safe to call concurrently (atomic claim-before-send). What was
 * missing for real 24/7 reliability is a way to TRIGGER it that doesn't
 * depend on a long-lived process — a `setInterval` dies the moment the
 * server process does, which is exactly what happens on every serverless
 * invocation. This route lets an external scheduler (Vercel Cron, or any
 * other cron service) trigger a single check, independent of whether a dev
 * server or any other process is still running.
 *
 * Protected by CRON_SECRET so this can't be triggered by anyone who finds
 * the URL. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`
 * automatically when CRON_SECRET is set as a project env var — see
 * vercel.json's crons entry for the schedule.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    await checkAndSendDueReminders();
    return Response.json({ ok: true, checkedAt: new Date().toISOString() });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Unknown error" }, { status: 500 });
  }
}
