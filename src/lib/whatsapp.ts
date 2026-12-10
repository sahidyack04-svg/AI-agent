import crypto from "crypto";

const GRAPH_VERSION = "v21.0";

export type WhatsAppConfig = {
  accessToken: string;
  phoneNumberId: string;
  recipientNumber: string;
  templateName: string;
  templateLang: string;
};

export function getWhatsAppConfig(): WhatsAppConfig | null {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const recipientNumber = process.env.WHATSAPP_RECIPIENT_NUMBER;
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME ?? "hello_world";
  const templateLang = process.env.WHATSAPP_TEMPLATE_LANG ?? "en_US";

  if (!accessToken || !phoneNumberId || !recipientNumber) return null;
  return { accessToken, phoneNumberId, recipientNumber, templateName, templateLang };
}

function maskRecipient(number: string | undefined): string | null {
  if (!number) return null;
  const visible = number.slice(-2);
  return `${"•".repeat(Math.max(number.length - 2, 3))}${visible}`;
}

export function whatsappConfigStatus() {
  const appId = process.env.WHATSAPP_APP_ID || null;
  const accessToken = Boolean(process.env.WHATSAPP_ACCESS_TOKEN);
  const phoneNumberId = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID);
  const businessAccountId = Boolean(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID);
  const recipientNumber = Boolean(process.env.WHATSAPP_RECIPIENT_NUMBER);
  const verifyToken = Boolean(process.env.WHATSAPP_VERIFY_TOKEN);
  const appSecret = Boolean(process.env.WHATSAPP_APP_SECRET);

  const missing: string[] = [];
  if (!accessToken) missing.push("WHATSAPP_ACCESS_TOKEN");
  if (!phoneNumberId) missing.push("WHATSAPP_PHONE_NUMBER_ID");
  if (!recipientNumber) missing.push("WHATSAPP_RECIPIENT_NUMBER");
  if (!businessAccountId) missing.push("WHATSAPP_BUSINESS_ACCOUNT_ID (needed for template management, not for sending)");
  if (!verifyToken) missing.push("WHATSAPP_VERIFY_TOKEN (needed for delivery-status webhook)");
  if (!appSecret) missing.push("WHATSAPP_APP_SECRET (needed to verify webhook signatures)");

  return {
    appId,
    accessToken,
    phoneNumberId,
    businessAccountId,
    recipientNumber,
    recipientNumberMasked: maskRecipient(process.env.WHATSAPP_RECIPIENT_NUMBER),
    verifyToken,
    appSecret,
    templateName: process.env.WHATSAPP_TEMPLATE_NAME ?? "hello_world (default placeholder template)",
    templateLang: process.env.WHATSAPP_TEMPLATE_LANG ?? "en_US",
    configured: getWhatsAppConfig() !== null,
    missing,
  };
}

export type SendResult = { ok: true; messageId: string } | { ok: false; error: string };

/**
 * Sends a WhatsApp template message via the Cloud API. Reminders are
 * business-initiated (not a reply within a user's 24h session window), so
 * Meta requires a pre-approved Message Template rather than free-form text.
 * The default "hello_world" sample template has no body variables; a real
 * reminder template (e.g. "reminder_notification" with a {{1}} placeholder)
 * must be created and approved in Meta's WhatsApp Manager before bodyText
 * actually appears in the delivered message.
 */
export async function sendWhatsAppReminder(bodyText: string): Promise<SendResult> {
  const config = getWhatsAppConfig();
  if (!config) {
    return {
      ok: false,
      error:
        "WhatsApp isn't configured. Set WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, and WHATSAPP_RECIPIENT_NUMBER in .env.",
    };
  }

  // Zero-spend policy: as of Meta's Oct 1 2026 pricing change, business-initiated
  // template messages (the only kind this function can send — see the docstring
  // above) have NO free allowance at all, unlike free-form service replies
  // which still get 1,000/month free. Every call here would therefore incur a
  // real charge. Require an explicit opt-in rather than ever spending silently.
  if (process.env.WHATSAPP_ACCEPT_TEMPLATE_CHARGES !== "true") {
    return {
      ok: false,
      error:
        "Skipped: WhatsApp template messages are billed per-send with no free tier (Meta pricing change effective 2026-10-01). Set WHATSAPP_ACCEPT_TEMPLATE_CHARGES=true to explicitly allow paid sends.",
    };
  }

  const usesPlaceholderTemplate = config.templateName === "hello_world";
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${config.phoneNumberId}/messages`;

  const payload = {
    messaging_product: "whatsapp",
    to: config.recipientNumber,
    type: "template",
    template: {
      name: config.templateName,
      language: { code: config.templateLang },
      ...(usesPlaceholderTemplate
        ? {}
        : { components: [{ type: "body", parameters: [{ type: "text", text: bodyText }] }] }),
    },
  };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const msg = data?.error?.message ?? `WhatsApp API returned ${res.status}`;
      return { ok: false, error: msg };
    }

    const messageId = data?.messages?.[0]?.id;
    if (!messageId) {
      return { ok: false, error: "WhatsApp API did not confirm a message ID" };
    }
    return { ok: true, messageId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "WhatsApp request failed";
    return { ok: false, error: msg };
  }
}

/**
 * Sends free-form text — only valid inside the 24h "customer service window"
 * that opens when a contact messages the business number (unlike
 * sendWhatsAppReminder's business-initiated template send, which is outside
 * that window and therefore requires a pre-approved template). Used
 * exclusively for Phase 10 auto-replies, always sent in direct response to
 * an inbound message, so the window is always open at send time.
 */
export async function sendWhatsAppText(toNumber: string, bodyText: string): Promise<SendResult> {
  const config = getWhatsAppConfig();
  if (!config) {
    return {
      ok: false,
      error:
        "WhatsApp isn't configured. Set WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, and WHATSAPP_RECIPIENT_NUMBER in .env.",
    };
  }

  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${config.phoneNumberId}/messages`;
  const payload = {
    messaging_product: "whatsapp",
    to: toNumber,
    type: "text",
    text: { body: bodyText },
  };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const msg = data?.error?.message ?? `WhatsApp API returned ${res.status}`;
      return { ok: false, error: msg };
    }

    const messageId = data?.messages?.[0]?.id;
    if (!messageId) {
      return { ok: false, error: "WhatsApp API did not confirm a message ID" };
    }
    return { ok: true, messageId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "WhatsApp request failed";
    return { ok: false, error: msg };
  }
}

/**
 * Verifies the X-Hub-Signature-256 header Meta attaches to webhook deliveries.
 * Without WHATSAPP_APP_SECRET configured we cannot verify authenticity, so
 * callers should treat an unverifiable webhook as untrusted (but not crash).
 */
export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) return false;
  if (!signatureHeader?.startsWith("sha256=")) return false;

  const expected = crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const provided = signatureHeader.slice("sha256=".length);

  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(provided, "hex"));
  } catch {
    return false;
  }
}
