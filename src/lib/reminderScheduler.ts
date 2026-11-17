import { prisma } from "@/lib/db";
import { sendWhatsAppReminder } from "@/lib/whatsapp";
import { buildDiscoveryDigestText } from "@/lib/discovery";

const MAX_RETRIES = 3;
const POLL_INTERVAL_MS = 60_000;

let isRunning = false;
let started = false;

function nextOccurrence(dueAt: Date, repeat: string): Date {
  const next = new Date(dueAt);
  if (repeat === "daily") next.setDate(next.getDate() + 1);
  else if (repeat === "weekly") next.setDate(next.getDate() + 7);
  return next;
}

export async function checkAndSendDueReminders(): Promise<void> {
  if (isRunning) return;
  isRunning = true;
  try {
    const due = await prisma.reminder.findMany({
      where: { channel: "whatsapp", status: "scheduled", dueAt: { lte: new Date() } },
    });

    for (const reminder of due) {
      const text = reminder.isDiscoveryDigest ? await buildDiscoveryDigestText() : reminder.text;
      const result = await sendWhatsAppReminder(text);
      const lastAttemptAt = new Date();

      if (result.ok) {
        const isRecurring = reminder.repeat === "daily" || reminder.repeat === "weekly";
        await prisma.reminder.update({
          where: { id: reminder.id },
          data: isRecurring
            ? {
                dueAt: nextOccurrence(reminder.dueAt, reminder.repeat),
                retryCount: 0,
                lastAttemptAt,
                lastError: null,
                whatsappMsgId: result.messageId,
              }
            : {
                status: "sent",
                lastAttemptAt,
                lastError: null,
                whatsappMsgId: result.messageId,
              },
        });
      } else {
        const retryCount = reminder.retryCount + 1;
        await prisma.reminder.update({
          where: { id: reminder.id },
          data: {
            retryCount,
            lastAttemptAt,
            lastError: result.error,
            status: retryCount >= MAX_RETRIES ? "failed" : "scheduled",
          },
        });
      }
    }
  } finally {
    isRunning = false;
  }
}

export function startReminderScheduler(): void {
  if (started) return;
  started = true;
  setInterval(() => {
    checkAndSendDueReminders().catch((err) => {
      console.error("[reminder-scheduler] tick failed:", err);
    });
  }, POLL_INTERVAL_MS);
  console.log("[reminder-scheduler] started — polling every 60s for due WhatsApp reminders");
}
