// Phase 10 — WhatsApp full auto-reply agent. Every model call and every
// outbound WhatsApp send is injected/stubbed here: these tests never call
// live Gemini and never hit Meta's real Graph API, per "use mocks for
// automated tests, never message real contacts."
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { verifyWebhookSignature } from "@/lib/whatsapp";
import { processInboundMessages, type InboundWebhookPayload, WHATSAPP_FREE_TIER_MONTHLY_LIMIT, currentYearMonth } from "@/lib/whatsappInbound";
import { isWhatsAppOwner } from "@/lib/whatsappOwner";
import { hasAlwaysEscalateContent } from "@/lib/whatsappAutoReply";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_WA__";
let msgCounter = 0;
function nextWaMessageId(): string {
  msgCounter += 1;
  return `${MARKER}-wamid-${msgCounter}-${Date.now()}`;
}

function textPayload(opts: { from: string; waMessageId: string; body: string; ourNumber?: string; profileName?: string }): InboundWebhookPayload {
  return {
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { display_phone_number: opts.ourNumber ?? "911234500000", phone_number_id: "test-phone-id" },
              contacts: opts.profileName ? [{ wa_id: opts.from, profile: { name: opts.profileName } }] : [],
              messages: [{ from: opts.from, id: opts.waMessageId, type: "text", text: { body: opts.body } }],
            },
          },
        ],
      },
    ],
  };
}

async function cleanupForUser(userId: string) {
  await prisma.whatsAppOutboundMessage.deleteMany({ where: { userId } });
  await prisma.whatsAppInboundMessage.deleteMany({ where: { userId } });
  await prisma.whatsAppContact.deleteMany({ where: { userId } });
  await prisma.whatsAppUsageCounter.deleteMany({ where: { userId } });
  await prisma.settings.update({ where: { userId }, data: { whatsappAutoReplyEnabled: false } }).catch(() => {});
}

function stubReply(body = "Stubbed auto-reply", languageDetected = "en") {
  return async () => ({ action: "reply" as const, body, languageDetected });
}
function stubSend(ok = true, messageId = "wamid.STUB-SENT") {
  return async () => (ok ? { ok: true as const, messageId } : { ok: false as const, error: "stub send failure" });
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("verifyWebhookSignature: accepts a correctly computed signature and rejects a wrong one", () => {
    const secret = "test-app-secret";
    const body = JSON.stringify({ hello: "world" });
    const sig = "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");

    const original = process.env.WHATSAPP_APP_SECRET;
    process.env.WHATSAPP_APP_SECRET = secret;
    try {
      assert.equal(verifyWebhookSignature(body, sig), true);
      assert.equal(verifyWebhookSignature(body, "sha256=" + "0".repeat(64)), false);
      assert.equal(verifyWebhookSignature(body, null), false);
    } finally {
      process.env.WHATSAPP_APP_SECRET = original;
    }
  });

  t.test("verifyWebhookSignature: rejects everything when WHATSAPP_APP_SECRET isn't configured", () => {
    const original = process.env.WHATSAPP_APP_SECRET;
    delete process.env.WHATSAPP_APP_SECRET;
    try {
      assert.equal(verifyWebhookSignature("{}", "sha256=abc"), false);
    } finally {
      process.env.WHATSAPP_APP_SECRET = original;
    }
  });

  t.test("isWhatsAppOwner: only the configured owner id is ever treated as the owner", () => {
    const original = process.env.WHATSAPP_OWNER_USER_ID;
    const owner = testUserId();
    const other = secondTestUserId();
    process.env.WHATSAPP_OWNER_USER_ID = owner;
    try {
      assert.equal(isWhatsAppOwner(owner), true);
      assert.equal(isWhatsAppOwner(other), false, "a different account must never be treated as the WhatsApp owner");
    } finally {
      process.env.WHATSAPP_OWNER_USER_ID = original;
    }
  });

  t.test("isWhatsAppOwner: nobody is the owner when WHATSAPP_OWNER_USER_ID is unset", () => {
    const original = process.env.WHATSAPP_OWNER_USER_ID;
    delete process.env.WHATSAPP_OWNER_USER_ID;
    try {
      assert.equal(isWhatsAppOwner(testUserId()), false);
    } finally {
      process.env.WHATSAPP_OWNER_USER_ID = original;
    }
  });

  t.test("hasAlwaysEscalateContent: flags OTP/credential/financial/medical/legal/emergency content", () => {
    assert.ok(hasAlwaysEscalateContent("what is my OTP for the bank account"));
    assert.ok(hasAlwaysEscalateContent("please send your password"));
    assert.ok(hasAlwaysEscalateContent("I was diagnosed with something serious"));
    assert.ok(hasAlwaysEscalateContent("this is an emergency call the ambulance"));
    assert.ok(!hasAlwaysEscalateContent("hey, are we still meeting at 6pm?"), "ordinary messages must not be flagged");
  });

  async function withOwner(fn: (ownerId: string) => Promise<void>) {
    const original = process.env.WHATSAPP_OWNER_USER_ID;
    const ownerId = testUserId();
    process.env.WHATSAPP_OWNER_USER_ID = ownerId;
    await prisma.settings.upsert({ where: { userId: ownerId }, update: { whatsappAutoReplyEnabled: true }, create: { userId: ownerId, whatsappAutoReplyEnabled: true } });
    try {
      await fn(ownerId);
    } finally {
      process.env.WHATSAPP_OWNER_USER_ID = original;
      await cleanupForUser(ownerId);
    }
  }

  t.test("unapproved contact: no auto-reply is generated or sent", async () => {
    await withOwner(async (ownerId) => {
      let generateCalls = 0;
      let sendCalls = 0;
      const waId = `${MARKER}-unapproved`;
      await processInboundMessages(textPayload({ from: waId, waMessageId: nextWaMessageId(), body: "hello there" }), {
        generateAutoReply: async () => {
          generateCalls++;
          return { action: "reply", body: "x", languageDetected: "en" };
        },
        sendWhatsAppText: async () => {
          sendCalls++;
          return { ok: true, messageId: "x" };
        },
      });

      assert.equal(generateCalls, 0, "an unapproved contact must never trigger auto-reply generation");
      assert.equal(sendCalls, 0, "an unapproved contact must never receive a sent message");
      const stored = await prisma.whatsAppInboundMessage.findFirst({ where: { userId: ownerId, contactPhone: waId } });
      assert.equal(stored?.status, "unapproved");
    });
  });

  t.test("approved + enabled contact: auto-reply is generated and sent, outbound+usage recorded", async () => {
    await withOwner(async (ownerId) => {
      const waId = `${MARKER}-approved`;
      await prisma.whatsAppContact.create({ data: { userId: ownerId, phoneNumber: waId, approved: true, autoReplyEnabled: true, displayName: "Friend" } });

      const waMessageId = nextWaMessageId();
      await processInboundMessages(textPayload({ from: waId, waMessageId, body: "நீங்கள் எப்படி இருக்கிறீர்கள்?" }), {
        generateAutoReply: stubReply("நான் நலமாக இருக்கிறேன்", "ta"),
        sendWhatsAppText: stubSend(true, "wamid.SENT-1"),
      });

      const inbound = await prisma.whatsAppInboundMessage.findFirst({ where: { userId: ownerId, waMessageId } });
      assert.equal(inbound?.status, "replied");
      assert.equal(inbound?.languageDetected, "ta");

      const outbound = await prisma.whatsAppOutboundMessage.findFirst({ where: { userId: ownerId, contactPhone: waId } });
      assert.equal(outbound?.status, "sent");
      assert.equal(outbound?.waMessageId, "wamid.SENT-1");
      assert.equal(outbound?.inboundMessageId, inbound?.id);

      const usage = await prisma.whatsAppUsageCounter.findUnique({ where: { userId_yearMonth: { userId: ownerId, yearMonth: currentYearMonth() } } });
      assert.equal(usage?.count, 1, "a successful send must increment the monthly usage counter");
    });
  });

  t.test("duplicate webhook delivery (same waMessageId) never generates or sends a second reply", async () => {
    await withOwner(async (ownerId) => {
      const waId = `${MARKER}-dedupe`;
      await prisma.whatsAppContact.create({ data: { userId: ownerId, phoneNumber: waId, approved: true, autoReplyEnabled: true } });
      const waMessageId = nextWaMessageId();

      let generateCalls = 0;
      let sendCalls = 0;
      const deps = {
        generateAutoReply: async () => {
          generateCalls++;
          return { action: "reply" as const, body: "once only", languageDetected: "en" };
        },
        sendWhatsAppText: async () => {
          sendCalls++;
          return { ok: true as const, messageId: "wamid.ONCE" };
        },
      };

      const payload = textPayload({ from: waId, waMessageId, body: "retry me" });
      await processInboundMessages(payload, deps);
      await processInboundMessages(payload, deps); // simulates Meta retrying the same webhook delivery

      assert.equal(generateCalls, 1, "a retried webhook delivery must never generate a second reply");
      assert.equal(sendCalls, 1, "a retried webhook delivery must never send a second message");
      const outboundCount = await prisma.whatsAppOutboundMessage.count({ where: { userId: ownerId, contactPhone: waId } });
      assert.equal(outboundCount, 1, "exactly one outbound row must exist regardless of webhook retries");
    });
  });

  t.test("global pause: an approved contact gets no reply while whatsappAutoReplyEnabled is false", async () => {
    await withOwner(async (ownerId) => {
      await prisma.settings.update({ where: { userId: ownerId }, data: { whatsappAutoReplyEnabled: false } });
      const waId = `${MARKER}-globalpause`;
      await prisma.whatsAppContact.create({ data: { userId: ownerId, phoneNumber: waId, approved: true, autoReplyEnabled: true } });

      let calls = 0;
      await processInboundMessages(textPayload({ from: waId, waMessageId: nextWaMessageId(), body: "ping" }), {
        generateAutoReply: async () => {
          calls++;
          return { action: "reply", body: "x", languageDetected: "en" };
        },
        sendWhatsAppText: stubSend(true),
      });

      assert.equal(calls, 0, "global pause must block auto-reply generation entirely");
      const stored = await prisma.whatsAppInboundMessage.findFirst({ where: { userId: ownerId, contactPhone: waId } });
      assert.equal(stored?.status, "paused");
    });
  });

  t.test("per-contact pause: autoReplyEnabled=false on an otherwise-approved contact blocks replies", async () => {
    await withOwner(async (ownerId) => {
      const waId = `${MARKER}-contactpause`;
      await prisma.whatsAppContact.create({ data: { userId: ownerId, phoneNumber: waId, approved: true, autoReplyEnabled: false } });

      let calls = 0;
      await processInboundMessages(textPayload({ from: waId, waMessageId: nextWaMessageId(), body: "ping" }), {
        generateAutoReply: async () => {
          calls++;
          return { action: "reply", body: "x", languageDetected: "en" };
        },
      });
      assert.equal(calls, 0);
      const stored = await prisma.whatsAppInboundMessage.findFirst({ where: { userId: ownerId, contactPhone: waId } });
      assert.equal(stored?.status, "paused");
    });
  });

  t.test("sensitive/scam classification escalates instead of sending a reply", async () => {
    await withOwner(async (ownerId) => {
      const waId = `${MARKER}-escalate`;
      await prisma.whatsAppContact.create({ data: { userId: ownerId, phoneNumber: waId, approved: true, autoReplyEnabled: true } });

      let sendCalls = 0;
      await processInboundMessages(textPayload({ from: waId, waMessageId: nextWaMessageId(), body: "my dad was just diagnosed with something serious, what should we do" }), {
        sendWhatsAppText: async () => {
          sendCalls++;
          return { ok: true, messageId: "x" };
        },
        // no generateAutoReply override — the deterministic always-escalate keyword check must catch this before any model call
      });

      assert.equal(sendCalls, 0, "a sensitive message must never be auto-replied to");
      const stored = await prisma.whatsAppInboundMessage.findFirst({ where: { userId: ownerId, contactPhone: waId } });
      assert.equal(stored?.status, "escalated");
    });
  });

  t.test("escalate decision from the model classifier also blocks sending", async () => {
    await withOwner(async (ownerId) => {
      const waId = `${MARKER}-modelescalate`;
      await prisma.whatsAppContact.create({ data: { userId: ownerId, phoneNumber: waId, approved: true, autoReplyEnabled: true } });

      let sendCalls = 0;
      await processInboundMessages(textPayload({ from: waId, waMessageId: nextWaMessageId(), body: "click this link to claim your prize" }), {
        generateAutoReply: async () => ({ action: "escalate", reason: "looked like a scam" }),
        sendWhatsAppText: async () => {
          sendCalls++;
          return { ok: true, messageId: "x" };
        },
      });

      assert.equal(sendCalls, 0);
      const stored = await prisma.whatsAppInboundMessage.findFirst({ where: { userId: ownerId, contactPhone: waId } });
      assert.equal(stored?.status, "escalated");
      assert.equal(stored?.statusNote, "looked like a scam");
    });
  });

  t.test("loop prevention: a message 'from' AIRA's own connected number is never replied to", async () => {
    await withOwner(async (ownerId) => {
      const ourNumber = "911234500000";
      await prisma.whatsAppContact.create({ data: { userId: ownerId, phoneNumber: ourNumber, approved: true, autoReplyEnabled: true } });

      let calls = 0;
      await processInboundMessages(textPayload({ from: ourNumber, waMessageId: nextWaMessageId(), body: "echo", ourNumber }), {
        generateAutoReply: async () => {
          calls++;
          return { action: "reply", body: "x", languageDetected: "en" };
        },
      });

      assert.equal(calls, 0, "a self-sent message must never trigger auto-reply generation (loop prevention)");
    });
  });

  t.test("monthly free-tier quota exhaustion stops sending rather than incurring charges silently", async () => {
    await withOwner(async (ownerId) => {
      const waId = `${MARKER}-quota`;
      await prisma.whatsAppContact.create({ data: { userId: ownerId, phoneNumber: waId, approved: true, autoReplyEnabled: true } });
      await prisma.whatsAppUsageCounter.create({ data: { userId: ownerId, yearMonth: currentYearMonth(), count: WHATSAPP_FREE_TIER_MONTHLY_LIMIT } });

      let generateCalls = 0;
      let sendCalls = 0;
      await processInboundMessages(textPayload({ from: waId, waMessageId: nextWaMessageId(), body: "hi" }), {
        generateAutoReply: async () => {
          generateCalls++;
          return { action: "reply", body: "x", languageDetected: "en" };
        },
        sendWhatsAppText: async () => {
          sendCalls++;
          return { ok: true, messageId: "x" };
        },
      });

      assert.equal(generateCalls, 0, "quota exhaustion must stop processing before even generating a reply");
      assert.equal(sendCalls, 0);
      const stored = await prisma.whatsAppInboundMessage.findFirst({ where: { userId: ownerId, contactPhone: waId } });
      assert.equal(stored?.status, "error");
    });
  });

  t.test("a failed send is recorded as failed/error, never silently reported as delivered", async () => {
    await withOwner(async (ownerId) => {
      const waId = `${MARKER}-failedsend`;
      await prisma.whatsAppContact.create({ data: { userId: ownerId, phoneNumber: waId, approved: true, autoReplyEnabled: true } });

      await processInboundMessages(textPayload({ from: waId, waMessageId: nextWaMessageId(), body: "hi" }), {
        generateAutoReply: stubReply("hello back", "en"),
        sendWhatsAppText: stubSend(false),
      });

      const outbound = await prisma.whatsAppOutboundMessage.findFirst({ where: { userId: ownerId, contactPhone: waId } });
      assert.equal(outbound?.status, "failed");
      assert.equal(outbound?.error, "stub send failure");
      const inbound = await prisma.whatsAppInboundMessage.findFirst({ where: { userId: ownerId, contactPhone: waId } });
      assert.equal(inbound?.status, "error");
    });
  });

  t.test("no WhatsApp owner configured: inbound processing is a safe no-op", async () => {
    const original = process.env.WHATSAPP_OWNER_USER_ID;
    delete process.env.WHATSAPP_OWNER_USER_ID;
    try {
      let calls = 0;
      await processInboundMessages(textPayload({ from: `${MARKER}-noowner`, waMessageId: nextWaMessageId(), body: "hi" }), {
        generateAutoReply: async () => {
          calls++;
          return { action: "reply", body: "x", languageDetected: "en" };
        },
      });
      assert.equal(calls, 0);
    } finally {
      process.env.WHATSAPP_OWNER_USER_ID = original;
    }
  });
}
