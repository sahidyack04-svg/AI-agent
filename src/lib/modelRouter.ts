// The one place that decides which actually-configured, actually-reachable
// AI provider serves a given request — replacing the old hardcoded
// "ON_VERCEL ? gemini : ollama" assumption with a real capability/reachability
// check, per "only use models and provider integrations that are actually
// configured and accessible." ON_VERCEL is still used as a cheap optimization
// (skip a health check that can never succeed from Vercel's serverless
// functions), never as the sole gate — if OLLAMA_HOST is ever pointed at a
// reachable instance from a non-local environment, this notices.
//
// Model tier policy (explicitly confirmed, not assumed): stay on the
// flash-lite cost tier always. The fallback model below is the SAME cost
// tier as the primary — a different alias/version Google serves under the
// same pricing, used only to retry a quota/rate-limit error on the primary.
// This never escalates to a pricier tier automatically.
export const GEMINI_PRIMARY_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_FALLBACK_MODELS = ["gemini-flash-lite-latest"];

const OLLAMA_HOST = process.env.OLLAMA_HOST ?? "http://localhost:11434";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY);
}

let cachedOllamaReachable: { value: boolean; checkedAt: number } | null = null;
const OLLAMA_HEALTH_CACHE_MS = 5000; // avoids hammering Ollama with a health check on every single chat turn

export async function isOllamaReachable(): Promise<boolean> {
  if (cachedOllamaReachable && Date.now() - cachedOllamaReachable.checkedAt < OLLAMA_HEALTH_CACHE_MS) {
    return cachedOllamaReachable.value;
  }
  let reachable = false;
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/tags`, { signal: AbortSignal.timeout(1500) });
    reachable = res.ok;
  } catch {
    reachable = false;
  }
  cachedOllamaReachable = { value: reachable, checkedAt: Date.now() };
  return reachable;
}

export type ChatProvider = "gemini" | "ollama" | "none";

/**
 * onVercelHint: true when this process is known to be a Vercel serverless
 * function, where a local Ollama instance can never be reached — skips the
 * doomed health check as a pure latency optimization. It never substitutes
 * for the real reachability/configuration checks below.
 */
export async function chooseChatProvider(onVercelHint: boolean): Promise<ChatProvider> {
  if (!onVercelHint && (await isOllamaReachable())) return "ollama";
  if (isGeminiConfigured()) return "gemini";
  return "none";
}

export function isQuotaError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();
  return lower.includes("quota") || lower.includes("resource_exhausted") || lower.includes("429");
}
