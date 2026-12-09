import { prisma } from "@/lib/db";
import { verifyWebhookSignature } from "@/lib/whatsapp";
import { processInboundMessages, type InboundWebhookPayload } from "@/lib/whatsappInbound";

/**
 * Handshake Meta performs once, when you enter this URL + a verify token
 * (WHATSAPP_VERIFY_TOKEN, chosen by you) into the App dashboard's Webhooks
 * screen. This endpoint must be reachable over public HTTPS at that time —
 * on localhost that means running it behind a tunnel (e.g. ngrok) first.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === "subscribe" && verifyToken && token === verifyToken) {
    return new Response(challenge ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

type StatusEntry = {
  id: string;
  status: "sent" | "delivered" | "read" | "failed";
  timestamp: string;
  errors?: Array<{ title?: string; message?: string }>;
};

type WebhookPayload = {
  entry?: Array<{
    changes?: Array<{ value?: { statuses?: StatusEntry[] } }>;
  }>;
};

/**
 * Phase 10 — Meta also delivers inbound user messages through this exact
 * same webhook (entry[].changes[].value.messages[], alongside the delivery
 * statuses above). processInboundMessages re-parses the already-verified
 * rawBody independently since the two features (delivery status vs. inbound
 * auto-reply) use disjoint fields of the same payload shape and are kept
 * separate here deliberately, so the existing status-handling loop above is
 * left untouched.
 */

/**
 * Receives delivery-status callbacks ("sent" -> "delivered" -> "read", or
 * "failed") for messages previously submitted via sendWhatsAppReminder.
 * This is the only source of truth for actual delivery — a successful
 * Graph API response only confirms Meta *accepted* the message for sending.
 */
export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256");

  if (!verifyWebhookSignature(rawBody, signature)) {
    console.warn(
      "[whatsapp-webhook] rejected: missing/invalid X-Hub-Signature-256 (set WHATSAPP_APP_SECRET to enable verification)"
    );
    return Response.json({ ok: false, error: "signature verification failed" }, { status: 401 });
  }

  let payload: WebhookPayload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ ok: false, error: "invalid JSON" }, { status: 400 });
  }

  const statuses =
    payload.entry?.flatMap((e) => e.changes ?? []).flatMap((c) => c.value?.statuses ?? []) ?? [];

  for (const s of statuses) {
    try {
      const reminder = await prisma.reminder.findFirst({ where: { whatsappMsgId: s.id } });
      if (!reminder) continue;

      const data: Record<string, unknown> = { deliveryStatus: s.status };
      if (s.status === "delivered") data.deliveredAt = new Date(Number(s.timestamp) * 1000);
      if (s.status === "read") data.readAt = new Date(Number(s.timestamp) * 1000);
      if (s.status === "failed") {
        data.deliveryError = s.errors?.[0]?.message ?? s.errors?.[0]?.title ?? "Delivery failed";
      }

      await prisma.reminder.update({ where: { id: reminder.id }, data });
    } catch (err) {
      console.error("[whatsapp-webhook] failed to apply status update:", err);
    }
  }

  try {
    await processInboundMessages(payload as InboundWebhookPayload);
  } catch (err) {
    console.error("[whatsapp-webhook] failed to process inbound message(s):", err);
  }

  // Meta requires a fast 200 regardless of per-item outcome, or it will retry the whole batch.
  return Response.json({ ok: true });
}
