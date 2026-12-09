import { sendWhatsAppReminder } from "@/lib/whatsapp";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST() {
  try {
    await requireUserId();
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }

  const result = await sendWhatsAppReminder("This is a test message from AIRA.");
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 502 });
  }
  return Response.json({ ok: true, messageId: result.messageId });
}
