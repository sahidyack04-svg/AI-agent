import { prisma } from "@/lib/db";
import { sendWhatsAppText as realSendWhatsAppText } from "@/lib/whatsapp";
import { generateAutoReply as realGenerateAutoReply, type GenerateAutoReplyArgs, type AutoReplyDecision } from "@/lib/whatsappAutoReply";
import { whatsappOwnerUserId } from "@/lib/whatsappOwner";

/** Meta's current free tier (verified against Meta's pricing page): 1,000 service-conversation messages per phone number per month, then billed per message. Never auto-upgraded to paid sending. */
export const WHATSAPP_FREE_TIER_MONTHLY_LIMIT = 1000;

export type InboundMessageEntry = {
  from: string;
  id: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
};

export type InboundWebhookValue = {
  metadata?: { phone_number_id?: string; display_phone_number?: string };
  contacts?: Array<{ profile?: { name?: string }; wa_id?: string }>;
  messages?: InboundMessageEntry[];
};

export type InboundWebhookPayload = {
  entry?: Array<{ changes?: Array<{ value?: InboundWebhookValue }> }>;
};

export type ProcessInboundDeps = {
  generateAutoReply?: (args: GenerateAutoReplyArgs) => Promise<AutoReplyDecision>;
  sendWhatsAppText?: typeof realSendWhatsAppText;
};

function normalizeDigits(n: string | undefined | null): string {
  return (n ?? "").replace(/\D/g, "");
}

function currentYearMonth(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function incrementUsageCounter(userId: string): Promise<void> {
  const yearMonth = currentYearMonth();
  await prisma.whatsAppUsageCounter.upsert({
    where: { userId_yearMonth: { userId, yearMonth } },
    update: { count: { increment: 1 } },
    create: { userId, yearMonth, count: 1 },
  });
}

async function currentMonthUsage(userId: string): Promise<number> {
  const yearMonth = currentYearMonth();
  const counter = await prisma.whatsAppUsageCounter.findUnique({ where: { userId_yearMonth: { userId, yearMonth } } });
  return counter?.count ?? 0;
}

/**
 * Processes one already-signature-verified webhook delivery's inbound
 * messages (the `messages[]` array — delivery-status callbacks in
 * `statuses[]` are handled separately in the webhook route, unchanged).
 * Safe to call more than once for the same payload: each message is claimed
 * via a unique-constraint create on Meta's own message id, so a retried
 * webhook delivery can never be processed — or replied to — twice.
 */
export async function processInboundMessages(payload: InboundWebhookPayload, deps: ProcessInboundDeps = {}): Promise<void> {
  const generateAutoReply = deps.generateAutoReply ?? realGenerateAutoReply;
  const sendWhatsAppText = deps.sendWhatsAppText ?? realSendWhatsAppText;

  const ownerUserId = whatsappOwnerUserId();
  if (!ownerUserId) return; // no owner configured — nothing can be approved/replied to yet

  const values = payload.entry?.flatMap((e) => e.changes ?? []).map((c) => c.value).filter((v): v is InboundWebhookValue => Boolean(v)) ?? [];

  for (const value of values) {
    const ourNumber = normalizeDigits(value.metadata?.display_phone_number);
    const contactNames = new Map((value.contacts ?? []).map((c) => [c.wa_id, c.profile?.name] as const));

    for (const message of value.messages ?? []) {
      await processOneMessage(ownerUserId, message, ourNumber, contactNames.get(message.from) ?? null, { generateAutoReply, sendWhatsAppText });
    }
  }
}

async function processOneMessage(
  ownerUserId: string,
  message: InboundMessageEntry,
  ourNumberDigits: string,
  waProfileName: string | null,
  deps: Required<ProcessInboundDeps>,
): Promise<void> {
  // Loop prevention: a message "from" our own connected number is never a
  // real contact — AIRA must never reply to itself or chain-reply forever.
  const isSelfSent = Boolean(ourNumberDigits) && normalizeDigits(message.from) === ourNumberDigits;

  const contact = await prisma.whatsAppContact.findUnique({
    where: { userId_phoneNumber: { userId: ownerUserId, phoneNumber: message.from } },
  });

  const body = message.text?.body;
  const isSupportedType = (message.type ?? "text") === "text" && Boolean(body);

  // Claim this message id atomically — the unique constraint on waMessageId
  // is what makes "process each webhook message ID only once" a database
  // guarantee, not app logic. A retried delivery hits the unique violation
  // and is dropped here, before any reply could be generated or sent.
  let inbound: Awaited<ReturnType<typeof prisma.whatsAppInboundMessage.create>>;
  try {
    inbound = await prisma.whatsAppInboundMessage.create({
      data: {
        userId: ownerUserId,
        contactId: contact?.id ?? null,
        contactPhone: message.from,
        waMessageId: message.id,
        body: body ?? `[unsupported message type: ${message.type ?? "unknown"}]`,
        status: "received",
      },
    });
  } catch {
    return; // already processed this exact waMessageId — duplicate webhook delivery, skip entirely
  }

  async function finish(status: string, statusNote?: string) {
    await prisma.whatsAppInboundMessage.update({ where: { id: inbound.id }, data: { status, statusNote: statusNote ?? null } });
  }

  if (isSelfSent) {
    return finish("error", "Ignored: message appears to be from AIRA's own connected number (loop prevention).");
  }
  if (!isSupportedType) {
    return finish("error", "Unsupported message type for auto-reply (only plain text is handled).");
  }
  if (!contact || !contact.approved) {
    return finish("unapproved", "Sender is not an approved contact — no automatic reply was sent.");
  }

  const settings = await prisma.settings.findUnique({ where: { userId: ownerUserId } });
  if (!settings?.whatsappAutoReplyEnabled) {
    return finish("paused", "Global WhatsApp auto-reply is paused.");
  }
  if (!contact.autoReplyEnabled) {
    return finish("paused", "Auto-reply is turned off for this contact.");
  }

  const usedThisMonth = await currentMonthUsage(ownerUserId);
  if (usedThisMonth >= WHATSAPP_FREE_TIER_MONTHLY_LIMIT) {
    return finish(
      "error",
      `Monthly free-tier limit (${WHATSAPP_FREE_TIER_MONTHLY_LIMIT} messages) reached — auto-reply paused rather than incurring charges without approval.`,
    );
  }

  const decision = await deps.generateAutoReply({
    userId: ownerUserId,
    contactDisplayName: contact.displayName ?? waProfileName,
    incomingText: body!,
  });

  if (decision.action === "escalate") {
    return finish("escalated", decision.reason);
  }
  if (decision.action === "error") {
    return finish("error", decision.error);
  }

  // decision.action === "reply"
  const result = await deps.sendWhatsAppText(message.from, decision.body);
  if (!result.ok) {
    await prisma.whatsAppOutboundMessage.create({
      data: {
        userId: ownerUserId,
        contactId: contact.id,
        contactPhone: message.from,
        inboundMessageId: inbound.id,
        body: decision.body,
        status: "failed",
        error: result.error,
      },
    });
    return finish("error", result.error);
  }

  await prisma.whatsAppOutboundMessage.create({
    data: {
      userId: ownerUserId,
      contactId: contact.id,
      contactPhone: message.from,
      inboundMessageId: inbound.id,
      body: decision.body,
      waMessageId: result.messageId,
      status: "sent",
      sentAt: new Date(),
    },
  });
  await incrementUsageCounter(ownerUserId);
  await prisma.whatsAppInboundMessage.update({
    where: { id: inbound.id },
    data: { status: "replied", languageDetected: decision.languageDetected },
  });
}

export { currentMonthUsage, currentYearMonth };
