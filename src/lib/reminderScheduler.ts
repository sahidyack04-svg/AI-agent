import { prisma } from "@/lib/db";
import { sendWhatsAppReminder } from "@/lib/whatsapp";
import { buildDiscoveryDigestText } from "@/lib/discovery";

const MAX_RETRIES = 3;
const POLL_INTERVAL_MS = 60_000;
// If a reminder is stuck in "sending" longer than this (e.g. the process
// crashed mid-send), it's safe to assume the attempt never completed and
// release the claim so the next tick can retry it.
const STUCK_CLAIM_MS = 5 * 60_000;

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
    await prisma.reminder.updateMany({
      where: {
        channel: "whatsapp",
        status: "sending",
        lastAttemptAt: { lt: new Date(Date.now() - STUCK_CLAIM_MS) },
      },
      data: { status: "scheduled" },
    });

    const due = await prisma.reminder.findMany({
      where: { channel: "whatsapp", status: "scheduled", dueAt: { lte: new Date() } },
    });

    for (const reminder of due) {
      // Atomically claim the reminder before sending. If this update affects
      // zero rows, another tick (or instance) already claimed it — skip to
      // avoid sending the same message twice.
      const claim = await prisma.reminder.updateMany({
        where: { id: reminder.id, status: "scheduled" },
        data: { status: "sending", lastAttemptAt: new Date() },
      });
      if (claim.count === 0) continue;

      const text = reminder.isDiscoveryDigest ? await buildDiscoveryDigestText() : reminder.text;
      const result = await sendWhatsAppReminder(text);
      const lastAttemptAt = new Date();

      if (result.ok) {
        const isRecurring = reminder.repeat === "daily" || reminder.repeat === "weekly";
        await prisma.reminder.update({
          where: { id: reminder.id },
          data: isRecurring
            ? {
                status: "scheduled",
                dueAt: nextOccurrence(reminder.dueAt, reminder.repeat),
                retryCount: 0,
                lastAttemptAt,
                lastError: null,
                whatsappMsgId: result.messageId,
                deliveryStatus: "submitted",
                deliveryError: null,
                deliveredAt: null,
                readAt: null,
              }
            : {
                status: "sent",
                lastAttemptAt,
                lastError: null,
                whatsappMsgId: result.messageId,
                deliveryStatus: "submitted",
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
