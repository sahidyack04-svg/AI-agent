import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { isGeminiConfigured, isQuotaError } from "@/lib/modelRouter";
import {
  GEMINI_LIVE_MODEL,
  buildRealtimeToolDeclarations,
  buildRealtimeSystemInstruction,
  buildRealtimeSessionConfig,
  mintEphemeralToken,
  RealtimeConfigError,
} from "@/lib/realtimeSession";

/**
 * Mints a short-lived Gemini Live ephemeral token for the authenticated
 * user. Never accepts a request body — nothing client-supplied influences
 * identity, model choice, or tool set; everything is decided server-side
 * from requireUserId() and the user's own saved Settings/academic/memory
 * data. The permanent GOOGLE_GENERATIVE_AI_API_KEY never leaves this route.
 */
export async function POST() {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }

  const settings = await prisma.settings.findUnique({ where: { userId } });
  if (!settings?.realtimeVoiceEnabled) {
    return Response.json(
      { error: "Real-time Voice Mode isn't turned on for this account yet. Enable it in Settings first." },
      { status: 403 },
    );
  }
  if (!isGeminiConfigured()) {
    return Response.json({ error: "Real-time voice isn't configured on this server right now." }, { status: 503 });
  }

  const started = Date.now();
  try {
    const declarations = buildRealtimeToolDeclarations(userId);
    const systemInstruction = await buildRealtimeSystemInstruction(userId);
    const sessionConfig = buildRealtimeSessionConfig(declarations, systemInstruction);
    const token = await mintEphemeralToken(sessionConfig);

    await prisma.modelRequestLog
      .create({
        data: {
          userId,
          provider: "gemini",
          model: GEMINI_LIVE_MODEL,
          taskType: "voice",
          success: true,
          latencyMs: Date.now() - started,
        },
      })
      .catch(() => {});

    return Response.json({ token: token.name, expireTime: token.expireTime, model: GEMINI_LIVE_MODEL });
  } catch (err) {
    const quota = isQuotaError(err);
    await prisma.modelRequestLog
      .create({
        data: {
          userId,
          provider: "gemini",
          model: GEMINI_LIVE_MODEL,
          taskType: "voice",
          success: false,
          errorCategory: quota ? "quota" : err instanceof RealtimeConfigError ? "other" : "network",
          latencyMs: Date.now() - started,
        },
      })
      .catch(() => {});

    const message = quota
      ? "Real-time voice has temporarily hit its usage limit. Try again in a bit, or use classic Voice Mode / Chat."
      : err instanceof RealtimeConfigError
        ? err.message
        : "Couldn't start a real-time voice session right now.";
    return Response.json({ error: message }, { status: 502 });
  }
}
