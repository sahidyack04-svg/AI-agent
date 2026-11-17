import { sendWhatsAppReminder } from "@/lib/whatsapp";

export async function POST() {
  const result = await sendWhatsAppReminder("This is a test message from AIRA.");
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 502 });
  }
  return Response.json({ ok: true, messageId: result.messageId });
}
