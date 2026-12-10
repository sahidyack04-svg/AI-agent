// Guards the zero-spend policy on sendWhatsAppReminder (src/lib/whatsapp.ts):
// since Meta's Oct 1 2026 pricing change removed any free allowance for
// business-initiated template messages, this function must refuse to call
// Meta's Graph API at all unless explicitly opted in — never spend silently.
// Never hits the live Graph API: fetch is never reached because the guard
// returns before any network call when the opt-in env var is unset.
import assert from "node:assert/strict";
import { sendWhatsAppReminder } from "@/lib/whatsapp";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("sendWhatsAppReminder: refuses to send (and never calls fetch) without explicit opt-in", async () => {
    const originalAccept = process.env.WHATSAPP_ACCEPT_TEMPLATE_CHARGES;
    const originalToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const originalPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const originalRecipient = process.env.WHATSAPP_RECIPIENT_NUMBER;
    delete process.env.WHATSAPP_ACCEPT_TEMPLATE_CHARGES;
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "test-phone-id";
    process.env.WHATSAPP_RECIPIENT_NUMBER = "911234567890";

    const originalFetch = global.fetch;
    let fetchCalls = 0;
    global.fetch = (async () => {
      fetchCalls++;
      throw new Error("fetch must never be called while the zero-spend guard is active");
    }) as typeof fetch;

    try {
      const result = await sendWhatsAppReminder("test");
      assert.equal(result.ok, false);
      assert.match((result as { error: string }).error, /no free tier/i);
      assert.equal(fetchCalls, 0, "the Graph API must never be called without explicit opt-in");
    } finally {
      global.fetch = originalFetch;
      process.env.WHATSAPP_ACCEPT_TEMPLATE_CHARGES = originalAccept;
      process.env.WHATSAPP_ACCESS_TOKEN = originalToken;
      process.env.WHATSAPP_PHONE_NUMBER_ID = originalPhoneId;
      process.env.WHATSAPP_RECIPIENT_NUMBER = originalRecipient;
    }
  });

  t.test("sendWhatsAppReminder: still refuses when WhatsApp isn't configured at all (unrelated to the opt-in)", async () => {
    const originalToken = process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    try {
      const result = await sendWhatsAppReminder("test");
      assert.equal(result.ok, false);
      assert.match((result as { error: string }).error, /isn't configured/i);
    } finally {
      process.env.WHATSAPP_ACCESS_TOKEN = originalToken;
    }
  });
}
