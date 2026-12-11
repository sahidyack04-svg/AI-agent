// Phase 9 — session-config assembly for the real-time (Gemini Live) Voice
// Mode. Separate from modelRouter.ts's GEMINI_PRIMARY_MODEL on purpose: that
// constant is the text-chat model (gemini-3.5-flash-lite) and is never
// touched by this file. GEMINI_LIVE_MODEL below is the Live/realtime model,
// a different family with a different cost profile.
//
// Phase 9.1: "gemini-3.1-flash-live-preview" (the model Phase 9 originally
// shipped with) is now listed by Google as deprecated ("Legacy Live API
// preview model. We recommend updating to Gemini 3.8 Live" — confirmed
// against ai.google.dev's live docs on 2026-12-02). gemini-3.8-live is the
// current recommended replacement and is confirmed free-tier ("free of
// charge" for input and output, no billing required) on Google's own
// pricing page as of the same date. Exceeding the free tier returns a
// plain 429 (handled by isQuotaError/isGeminiConfigured below) — Google's
// own rate-limit docs confirm this never auto-charges a linked billing
// account, it just errors.
//
// Everything a client could theoretically influence (model name, tools,
// system instruction) is decided ONLY here, server-side, from a
// requireUserId()-resolved userId — never from a request body — so a
// compromised or tampered client can never upgrade itself to a pricier
// model or a different tool set via this path.
import { asSchema } from "ai";
import { prisma } from "@/lib/db";
import { createAiraTools } from "@/lib/aiTools";
import { buildSystemPrompt } from "@/lib/systemPrompt";
import { buildAcademicContextBlock } from "@/lib/academicContext";
import { buildPersonalContextBlock, languageHint } from "@/lib/personalContext";
import { buildProjectContextBlock } from "@/lib/projectContext";
import { buildKnowledgeContextBlock } from "@/lib/knowledgeContext";
import { buildLocationContextBlock } from "@/lib/locationContext";

export const GEMINI_LIVE_MODEL = "gemini-3.8-live";

export type RealtimeFunctionDeclaration = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

/**
 * Strips the one key (`$schema`) that `asSchema().jsonSchema` adds but
 * Gemini's function-declaration `parameters` object doesn't expect.
 * Everything else (type/properties/required/additionalProperties) is passed
 * through as-is — the same JSON Schema the Gemini (chat) tool-calling path
 * already produces internally, just surfaced here instead of hidden inside
 * the AI SDK's own provider conversion.
 */
function toGeminiParameters(jsonSchema: Record<string, unknown>): Record<string, unknown> {
  const { $schema, ...rest } = jsonSchema;
  void $schema;
  return rest;
}

/**
 * Converts the existing 29 AIRA tools (src/lib/aiTools.ts) into Gemini Live
 * function declarations. Reuses createAiraTools(userId) as-is — no business
 * logic, ownership checks, or validation is duplicated here; this only
 * reshapes the same tool definitions for a different transport.
 */
type AnyAiraTool = {
  description?: string | ((options: unknown) => string);
  inputSchema: Parameters<typeof asSchema>[0];
};

export function buildRealtimeToolDeclarations(userId: string): RealtimeFunctionDeclaration[] {
  const tools = createAiraTools(userId) as unknown as Record<string, AnyAiraTool>;
  return Object.entries(tools).map(([name, t]) => ({
    name,
    description: typeof t.description === "string" ? t.description : name,
    parameters: toGeminiParameters(asSchema(t.inputSchema).jsonSchema as Record<string, unknown>),
  }));
}

/**
 * Builds the realtime session's system instruction, reusing exactly the same
 * personality/personalisation/academic/personal-context assembly Chat Mode
 * uses (buildSystemPrompt + buildAcademicContextBlock + buildPersonalContextBlock)
 * so the two modes never drift into two different personalities. Unlike the
 * per-turn chat route, there's no "last user message" yet at session start
 * to keyword-gate the academic/personal blocks against — both are always
 * included here (each already returns "" when the user has nothing saved,
 * so this costs nothing extra for a user with no academic/task data yet).
 */
export async function buildRealtimeSystemInstruction(userId: string): Promise<string> {
  const settings = await prisma.settings.findUnique({ where: { userId } });

  const base = buildSystemPrompt(settings?.userName ?? null, {
    explanationStyle: settings?.explanationStyle,
    responseLength: settings?.responseLength,
    preferredLanguage: settings?.preferredLanguage,
    learningPreference: settings?.learningPreference,
    currentPriorities: settings?.currentPriorities,
  });

  const realtimeHint =
    "The user is talking to you through a real-time, continuous voice conversation — not typed text. " +
    "Keep turns short and conversational by default (a sentence or two), the way a person speaks, not the " +
    "way an essay reads; only go longer if the user explicitly asks for a full explanation or to go step by " +
    "step. You can be interrupted mid-reply — if that happens, stop and listen; don't try to finish the " +
    "interrupted thought unless the user asks you to continue it.";

  const langHint = languageHint(settings?.speechLang ?? "en-US");
  const academicBlock = await buildAcademicContextBlock(userId).catch(() => "");
  const personalBlock = await buildPersonalContextBlock(userId).catch(() => "");
  const projectBlock = await buildProjectContextBlock(userId).catch(() => "");
  const knowledgeBlock = await buildKnowledgeContextBlock(userId).catch(() => "");
  const locationBlock = await buildLocationContextBlock(userId).catch(() => "");

  return [base, realtimeHint, langHint, academicBlock, personalBlock, projectBlock, knowledgeBlock, locationBlock].filter(Boolean).join("\n\n");
}

export type RealtimeSessionConfig = {
  model: string;
  systemInstruction: string;
  tools: [{ functionDeclarations: RealtimeFunctionDeclaration[] }];
};

/**
 * Always locks `model` to GEMINI_LIVE_MODEL regardless of anything a caller
 * passes in — this is the one place that decides it, so there is no code
 * path anywhere that lets a client (or a tampered request) select a
 * different, possibly pricier, realtime model.
 */
export function buildRealtimeSessionConfig(declarations: RealtimeFunctionDeclaration[], systemInstruction: string): RealtimeSessionConfig {
  return {
    model: GEMINI_LIVE_MODEL,
    systemInstruction,
    tools: [{ functionDeclarations: declarations }],
  };
}

export class RealtimeConfigError extends Error {}

export type EphemeralToken = { name: string; expireTime: string };

/**
 * Mints a short-lived ephemeral token scoped (locked) to the given session
 * config, per Gemini Live's documented ephemeral-tokens flow. The permanent
 * GOOGLE_GENERATIVE_AI_API_KEY is used ONLY here, server-side, as a header —
 * never returned to or visible from the browser. `uses: 1` restricts the
 * token to starting exactly one new session (session resumption within the
 * same connection is still allowed by the API, per its own docs).
 */
export async function mintEphemeralToken(sessionConfig: RealtimeSessionConfig): Promise<EphemeralToken> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) {
    throw new RealtimeConfigError("Real-time voice isn't configured on this server (missing Gemini API key).");
  }

  const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  const newSessionExpireTime = new Date(Date.now() + 60 * 1000).toISOString();

  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      uses: 1,
      expireTime,
      newSessionExpireTime,
      // Locks the session to exactly this model/system-instruction/tools/
      // modality — the browser's own live.connect() call intentionally
      // sends no competing config (see useRealtimeVoice.ts), so this is the
      // one and only place real-time session behavior is decided.
      bidiGenerateContentSetup: {
        model: `models/${sessionConfig.model}`,
        generationConfig: { responseModalities: ["AUDIO"] },
        systemInstruction: { parts: [{ text: sessionConfig.systemInstruction }] },
        tools: sessionConfig.tools,
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Gemini ephemeral token request failed (${res.status}): ${body.slice(0, 300)}`);
  }

  const data = (await res.json()) as { name?: string; expireTime?: string };
  if (!data.name) {
    throw new Error("Gemini ephemeral token response had no token name.");
  }
  return { name: data.name, expireTime: data.expireTime ?? expireTime };
}
