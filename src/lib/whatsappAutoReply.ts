import { generateObject } from "ai";
import { google } from "@ai-sdk/google";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ON_VERCEL } from "@/lib/ollama";
import { chooseChatProvider, isQuotaError, GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODELS } from "@/lib/modelRouter";
import { buildAcademicContextBlock } from "@/lib/academicContext";
import { buildPersonalContextBlock } from "@/lib/personalContext";
import { selectRelevantMemories } from "@/lib/memoryRelevance";

/**
 * Deterministic safety floor, checked BEFORE any model call — never relies
 * solely on the model's own judgment for the spec's hard "never" list
 * (OTPs/passwords/bank details/credentials) or for topics that always need
 * a human (medical, legal, threats, emergencies). A match here always
 * escalates, regardless of what the model would have said.
 */
const ALWAYS_ESCALATE_KEYWORDS =
  /\b(otp|one[- ]time password|passcode|pin\s*(number|code)?|cvv|card\s*number|bank\s*(account|details)|account\s*number|ifsc|upi\s*id|routing\s*number|swift\s*code|aadhaar|pan\s*card|credit\s*card|debit\s*card|wire\s*transfer|transfer\s*money|send\s*money|login\s*credentials?|auth(entication)?\s*token|api\s*key|private\s*key|password|suicide|self[- ]harm|overdose|emergency|ambulance|police|threat(en(ed|ing)?)?|kill\s*(you|myself|him|her|them)|legal\s*notice|lawsuit|court\s*case|divorce|medical\s*(emergency|diagnosis)|diagnosed\s*with|hospitali[sz]ed)\b/i;

export function hasAlwaysEscalateContent(text: string): boolean {
  return ALWAYS_ESCALATE_KEYWORDS.test(text);
}

const AutoReplySchema = z.object({
  category: z.enum(["safe", "sensitive", "scam"]),
  languageDetected: z.enum(["ta", "en", "mixed", "other"]),
  reply: z
    .string()
    .nullable()
    .describe("The reply text to send, in the same language as the incoming message. Null when category is not 'safe'."),
});

export type AutoReplyDecision =
  | { action: "reply"; body: string; languageDetected: string }
  | { action: "escalate"; reason: string }
  | { action: "error"; error: string };

function buildWhatsAppAutoReplySystemPrompt(userName: string | null, contactDisplayName: string | null, contextBlock: string): string {
  const nameLine = userName ? `The device/account belongs to ${userName}.` : "";
  const contactLine = contactDisplayName ? `You are replying to an approved contact named "${contactDisplayName}".` : "You are replying to an approved WhatsApp contact.";
  return `You are AIRA, automatically replying to an incoming WhatsApp message on behalf of your user, with no human reviewing this specific reply before it sends. ${nameLine} ${contactLine}

You have NO tools and cannot take any action (you cannot create tasks, reminders, or memories, and cannot look anything up beyond what's given to you below) — only generate a short text reply, or decide the message needs a human.
The message may be in Tamil, English, or a natural Tamil-English mix ("Tanglish") — detect which, and reply in the SAME language/mix the sender used, naturally, not a stiff translation.

Classify the message into exactly one category:
- "safe": an ordinary conversational message you can answer concisely and honestly, using only the context given below. Set reply to your actual response.
- "sensitive": involves medical/health, legal, financial/high-stakes decisions, anything emotionally charged, a threat, an emergency, or anything else requiring human judgment rather than an automatic reply. Set reply to null.
- "scam": looks like a phishing attempt, a suspicious link, an unsolicited request for money/credentials, or any attempt to extract OTPs, passwords, bank/card details, or authentication tokens — regardless of who is asking. Set reply to null.

Never invent personal facts, commitments, plans, or event details that aren't in the context below — if you don't know something, say so honestly in the reply rather than guessing.
Never disclose or request OTPs, passwords, bank or payment information, or authentication tokens/credentials, under any circumstance.
Keep replies concise and conversational, like a real WhatsApp message — not an essay.
${contextBlock ? `\n${contextBlock}` : ""}`;
}

export type GenerateAutoReplyArgs = {
  userId: string;
  contactDisplayName: string | null;
  incomingText: string;
};

/** The real implementation — calls Gemini via the AI SDK. Callers (whatsappInbound.ts) accept this as an injectable dependency so tests never hit a live model. */
export async function generateAutoReply({ userId, contactDisplayName, incomingText }: GenerateAutoReplyArgs): Promise<AutoReplyDecision> {
  if (hasAlwaysEscalateContent(incomingText)) {
    return { action: "escalate", reason: "Message matched a always-escalate safety keyword (OTP/credentials/financial/medical/legal/emergency)." };
  }

  const provider = await chooseChatProvider(ON_VERCEL);
  if (provider !== "gemini") {
    return {
      action: "error",
      error:
        provider === "none"
          ? "No AI provider is currently configured or reachable."
          : "WhatsApp auto-reply requires the Gemini provider; local Ollama-only environments aren't supported for this feature yet.",
    };
  }

  const settings = await prisma.settings.findUnique({ where: { userId } });
  const allMemory = await prisma.memoryEntry.findMany({ where: { userId } });
  const relevantMemory = selectRelevantMemories(incomingText, allMemory);
  const memoryBlock = relevantMemory.length
    ? `Known facts about the user:\n${relevantMemory.map((m) => `- ${m.label}: ${m.content}`).join("\n")}`
    : "";
  const academicBlock = await buildAcademicContextBlock(userId).catch(() => "");
  const personalBlock = await buildPersonalContextBlock(userId).catch(() => "");
  const contextBlock = [memoryBlock, academicBlock, personalBlock].filter(Boolean).join("\n\n");

  const system = buildWhatsAppAutoReplySystemPrompt(settings?.userName ?? null, contactDisplayName, contextBlock);

  const modelsToTry = [GEMINI_PRIMARY_MODEL, ...GEMINI_FALLBACK_MODELS];
  let lastErr: unknown;
  for (const modelName of modelsToTry) {
    try {
      const { object } = await generateObject({
        model: google(modelName),
        schema: AutoReplySchema,
        system,
        prompt: incomingText,
      });

      if (object.category === "safe" && object.reply) {
        return { action: "reply", body: object.reply, languageDetected: object.languageDetected };
      }
      return {
        action: "escalate",
        reason:
          object.category === "scam"
            ? "Message looked like a scam, phishing attempt, or a request for credentials/financial details."
            : "Message needs human judgment (sensitive/personal/emotional/high-stakes topic).",
      };
    } catch (err) {
      lastErr = err;
      if (!isQuotaError(err)) break;
    }
  }
  return { action: "error", error: lastErr instanceof Error ? lastErr.message : "Auto-reply generation failed." };
}
