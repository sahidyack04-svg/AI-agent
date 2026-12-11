// Knowledge Studio's core pipeline: hash-based duplicate detection, chunk +
// embed, and search with real citations (document name + page number).
// Every figure/result here comes from an actual saved row — search returns
// [] rather than inventing a passage when nothing matches.
import crypto from "node:crypto";
import { cosineSimilarity } from "ai";
import { prisma } from "@/lib/db";
import { chunkText } from "@/lib/documentChunking";
import { embedChunkTexts, embedQueryText } from "@/lib/documentEmbedding";
import { tokenize } from "@/lib/memoryRelevance";

export function computeContentHash(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

export async function findDuplicateDocument(userId: string, contentHash: string) {
  return prisma.document.findFirst({ where: { userId, contentHash, archived: false } });
}

type CreateDocumentInput = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64: string | null;
  extractedText: string | null;
  parseError: string | null;
  collectionId?: number | null;
};

async function indexDocument(userId: string, documentId: number, extractedText: string): Promise<void> {
  const chunks = chunkText(extractedText);
  if (chunks.length === 0) {
    await prisma.document.update({ where: { id: documentId }, data: { status: "failed", error: "No readable text content found to index." } });
    return;
  }

  const { embeddings } = await embedChunkTexts(chunks.map((c) => c.text));
  await prisma.documentChunk.deleteMany({ where: { documentId } });
  await prisma.documentChunk.createMany({
    data: chunks.map((c, i) => ({
      userId,
      documentId,
      pageNumber: c.pageNumber,
      order: c.order,
      text: c.text,
      embedding: embeddings[i] ?? [],
    })),
  });

  const pageNumbers = chunks.map((c) => c.pageNumber).filter((n): n is number => n !== null);
  const pageCount = pageNumbers.length > 0 ? Math.max(...pageNumbers) : null;
  await prisma.document.update({ where: { id: documentId }, data: { status: "ready", error: null, pageCount } });
}

/**
 * Creates the Document row and runs the full pipeline (dedupe -> chunk ->
 * embed -> index). Returns duplicate:true without creating anything if an
 * identical (same extracted text) document already exists for this user.
 */
export async function createAndProcessDocument(
  userId: string,
  input: CreateDocumentInput,
): Promise<{ ok: true; duplicate: false; document: { id: number; status: string } } | { ok: true; duplicate: true; existingDocumentId: number } | { ok: false; error: string }> {
  if (input.parseError || !input.extractedText?.trim()) {
    const document = await prisma.document.create({
      data: {
        userId,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        dataBase64: input.dataBase64,
        extractedText: input.extractedText,
        contentHash: computeContentHash(`${input.fileName}:${input.sizeBytes}:${Date.now()}`), // no real text to hash on — never dedupe a failed upload against a real document
        collectionId: input.collectionId ?? null,
        status: "failed",
        error: input.parseError ?? "No text could be extracted from this file for search or analysis.",
      },
    });
    return { ok: true, duplicate: false, document: { id: document.id, status: document.status } };
  }

  const contentHash = computeContentHash(input.extractedText);
  const existing = await findDuplicateDocument(userId, contentHash);
  if (existing) return { ok: true, duplicate: true, existingDocumentId: existing.id };

  const document = await prisma.document.create({
    data: {
      userId,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      dataBase64: input.dataBase64,
      extractedText: input.extractedText,
      contentHash,
      collectionId: input.collectionId ?? null,
      status: "processing",
    },
  });

  await indexDocument(userId, document.id, input.extractedText);
  const final = await prisma.document.findUniqueOrThrow({ where: { id: document.id } });
  return { ok: true, duplicate: false, document: { id: final.id, status: final.status } };
}

export async function retryDocumentProcessing(userId: string, documentId: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const document = await prisma.document.findFirst({ where: { id: documentId, userId } });
  if (!document) return { ok: false, error: "Document not found." };
  if (!document.extractedText?.trim()) return { ok: false, error: "No extracted text is saved for this document to re-index — re-upload the original file." };

  await prisma.document.update({ where: { id: documentId }, data: { status: "processing", error: null } });
  await indexDocument(userId, documentId, document.extractedText);
  return { ok: true };
}

export type SearchResult = { documentId: number; documentName: string; pageNumber: number | null; snippet: string; score: number };

const SNIPPET_LENGTH = 320;

function keywordScore(queryWords: Set<string>, text: string): number {
  if (queryWords.size === 0) return 0;
  const words = tokenize(text);
  let overlap = 0;
  for (const w of queryWords) if (words.has(w)) overlap++;
  return overlap / queryWords.size;
}

/**
 * Returns the best-matching chunks for `query`, each with a real citation
 * (document name + page number — null page means the format has none).
 * Uses cosine similarity over real embeddings when available for THIS
 * search; otherwise falls back to deterministic keyword overlap. `mode`
 * tells the caller which actually ran, so nothing overstates "semantic".
 */
export async function searchDocuments(
  userId: string,
  query: string,
  opts: { documentId?: number; collectionId?: number; limit?: number } = {},
): Promise<{ results: SearchResult[]; mode: "semantic" | "keyword"; consideredChunks: number }> {
  const limit = opts.limit ?? 8;
  const chunks = await prisma.documentChunk.findMany({
    where: {
      userId,
      document: {
        status: "ready",
        archived: false,
        ...(opts.documentId ? { id: opts.documentId } : {}),
        ...(opts.collectionId ? { collectionId: opts.collectionId } : {}),
      },
    },
    include: { document: { select: { id: true, fileName: true } } },
    take: 2000, // bounded candidate set — ample for a personal library, keeps in-memory scoring cheap
  });

  if (chunks.length === 0) return { results: [], mode: "keyword", consideredChunks: 0 };

  const embeddedChunks = chunks.filter((c) => c.embedding.length > 0);
  const queryEmbedding = embeddedChunks.length > 0 ? await embedQueryText(query) : null;

  let scored: { chunk: (typeof chunks)[number]; score: number }[];
  let mode: "semantic" | "keyword";
  if (queryEmbedding) {
    mode = "semantic";
    scored = embeddedChunks.map((chunk) => ({ chunk, score: cosineSimilarity(queryEmbedding, chunk.embedding) }));
  } else {
    mode = "keyword";
    const queryWords = tokenize(query);
    scored = chunks.map((chunk) => ({ chunk, score: keywordScore(queryWords, chunk.text) }));
  }

  const results = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => ({
      documentId: s.chunk.document.id,
      documentName: s.chunk.document.fileName,
      pageNumber: s.chunk.pageNumber,
      snippet: s.chunk.text.length > SNIPPET_LENGTH ? `${s.chunk.text.slice(0, SNIPPET_LENGTH)}…` : s.chunk.text,
      score: Math.round(s.score * 1000) / 1000,
    }));

  await prisma.searchQuery.create({ data: { userId, query, resultCount: results.length, mode } });

  return { results, mode, consideredChunks: chunks.length };
}

export async function getKnowledgeDashboardSummary(userId: string) {
  const [total, ready, processing, failed, recent, collections, recentSearches] = await Promise.all([
    prisma.document.count({ where: { userId, archived: false } }),
    prisma.document.count({ where: { userId, archived: false, status: "ready" } }),
    prisma.document.count({ where: { userId, archived: false, status: "processing" } }),
    prisma.document.count({ where: { userId, archived: false, status: "failed" } }),
    prisma.document.findMany({ where: { userId, archived: false }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, fileName: true, status: true, createdAt: true } }),
    prisma.documentCollection.findMany({ where: { userId }, include: { _count: { select: { documents: true } } } }),
    prisma.searchQuery.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 5, select: { query: true, resultCount: true, mode: true, createdAt: true } }),
  ]);

  return {
    totalDocuments: total,
    readyCount: ready,
    processingCount: processing,
    failedCount: failed,
    recentDocuments: recent,
    collections: collections.map((c) => ({ id: c.id, name: c.name, documentCount: c._count.documents })),
    recentSearches,
  };
}
