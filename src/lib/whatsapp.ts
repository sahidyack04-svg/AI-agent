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

export function whatsappConfigStatus() {
  return {
    accessToken: Boolean(process.env.WHATSAPP_ACCESS_TOKEN),
    phoneNumberId: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID),
    recipientNumber: Boolean(process.env.WHATSAPP_RECIPIENT_NUMBER),
    templateName: process.env.WHATSAPP_TEMPLATE_NAME ?? "hello_world (default placeholder template)",
    templateLang: process.env.WHATSAPP_TEMPLATE_LANG ?? "en_US",
    configured: getWhatsAppConfig() !== null,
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
