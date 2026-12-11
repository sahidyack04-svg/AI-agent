// Real semantic embeddings via Gemini — the SAME already-configured,
// already-approved provider the rest of this app uses for chat (see
// src/lib/modelRouter.ts), never a new paid API/subscription. When Gemini
// isn't configured (e.g. local dev with only Ollama running), embeddings
// are simply unavailable — searchDocuments() then falls back to
// deterministic keyword overlap and the caller is told which mode ran, so
// the app never silently claims "semantic" search it didn't actually do.
import { embedMany } from "ai";
import { google } from "@ai-sdk/google";
import { isGeminiConfigured } from "@/lib/modelRouter";

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 768; // smaller than the 3072 default — plenty for personal-library-scale search, cheaper to store/compare

export type EmbedBatchResult = { embeddings: (number[] | null)[]; usedEmbeddings: boolean };

/**
 * Embeds a batch of chunk texts. Returns usedEmbeddings: false (and an
 * all-null array) when Gemini isn't configured or the call fails — never
 * throws, since a document's text extraction already succeeded and
 * shouldn't be marked "failed" just because the optional semantic layer
 * couldn't run.
 */
export async function embedChunkTexts(texts: string[]): Promise<EmbedBatchResult> {
  if (texts.length === 0) return { embeddings: [], usedEmbeddings: false };
  if (!isGeminiConfigured()) return { embeddings: texts.map(() => null), usedEmbeddings: false };

  try {
    const { embeddings } = await embedMany({
      model: google.embedding(EMBEDDING_MODEL),
      values: texts,
      providerOptions: { google: { outputDimensionality: EMBEDDING_DIMENSIONS } },
    });
    return { embeddings, usedEmbeddings: true };
  } catch {
    // Quota, network, or transient provider error — degrade to the keyword
    // fallback rather than failing the whole document.
    return { embeddings: texts.map(() => null), usedEmbeddings: false };
  }
}

export async function embedQueryText(query: string): Promise<number[] | null> {
  if (!isGeminiConfigured()) return null;
  try {
    const { embeddings } = await embedMany({
      model: google.embedding(EMBEDDING_MODEL),
      values: [query],
      providerOptions: { google: { outputDimensionality: EMBEDDING_DIMENSIONS } },
    });
    return embeddings[0] ?? null;
  } catch {
    return null;
  }
}
