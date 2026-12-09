import { requireUserId, UnauthorizedError } from "@/lib/session";

/**
 * The WhatsApp Business Platform connects ONE phone number (one set of
 * credentials in .env), not one per AIRA user — so exactly one AIRA account
 * can ever be "the account owner" for the Phase 10 auto-reply feature.
 * WHATSAPP_OWNER_USER_ID names that account. Every WhatsApp auto-reply route
 * must go through requireWhatsAppOwnerUserId() so no other signed-in user can
 * ever see or manage this owner's contacts/messages.
 */
export class NotWhatsAppOwnerError extends Error {
  constructor() {
    super("WhatsApp auto-reply isn't connected to your account.");
    this.name = "NotWhatsAppOwnerError";
  }
}

export function whatsappOwnerUserId(): string | null {
  return process.env.WHATSAPP_OWNER_USER_ID || null;
}

/** Pure ownership check, independent of session resolution — the real isolation guarantee: a userId that isn't the configured owner is never treated as one, regardless of which account is asking. */
export function isWhatsAppOwner(userId: string): boolean {
  const ownerId = whatsappOwnerUserId();
  return Boolean(ownerId) && userId === ownerId;
}

/** Throws UnauthorizedError if there's no session, NotWhatsAppOwnerError if the signed-in user isn't the configured owner. */
export async function requireWhatsAppOwnerUserId(): Promise<string> {
  const userId = await requireUserId();
  if (!isWhatsAppOwner(userId)) throw new NotWhatsAppOwnerError();
  return userId;
}

export { UnauthorizedError };

export function notWhatsAppOwnerResponse() {
  return Response.json(
    { error: "WhatsApp auto-reply isn't connected to your account.", connected: false },
    { status: 403 },
  );
}
