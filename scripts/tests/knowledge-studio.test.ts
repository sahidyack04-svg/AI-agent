// Integration tests for Knowledge Studio against the real database, using
// clearly-marked isolated test rows cleaned up within each test. Gemini is
// actually configured in this environment, but — matching every other test
// in this suite — these tests never make a live AI network call: they
// temporarily unset GOOGLE_GENERATIVE_AI_API_KEY so documentEmbedding.ts's
// own graceful-degradation path runs deterministically (keyword fallback),
// exercising the exact same real code the app falls back to when Gemini is
// genuinely unavailable.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { chunkText } from "@/lib/documentChunking";
import { computeContentHash, createAndProcessDocument, retryDocumentProcessing, searchDocuments, getKnowledgeDashboardSummary } from "@/lib/knowledgeSearch";
import { inferLinks, getRelevantConnections } from "@/lib/intelligenceGraph";
import { createAiraTools } from "@/lib/aiTools";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_KNOWLEDGE__";

async function withoutGemini<T>(fn: () => Promise<T>): Promise<T> {
  const original = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  try {
    return await fn();
  } finally {
    if (original !== undefined) process.env.GOOGLE_GENERATIVE_AI_API_KEY = original;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callTool<T>(tool: any, input: unknown): Promise<T> {
  return (await tool.execute(input, { toolCallId: "test", messages: [] })) as T;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("chunkText: splits PDF-style '-- Page N --' markers into real page-numbered chunks", () => {
    const text = "-- Page 1 --\nFirst page content.\n\n-- Page 2 --\nSecond page content.";
    const chunks = chunkText(text);
    assert.equal(chunks.length, 2);
    assert.equal(chunks[0].pageNumber, 1);
    assert.equal(chunks[1].pageNumber, 2);
    assert.ok(chunks[0].text.includes("First page"));
  });

  t.test("chunkText: a format with no page markers gets null page numbers, never guessed", () => {
    const chunks = chunkText("Just plain text with no page structure at all.");
    assert.equal(chunks.length, 1);
    assert.equal(chunks[0].pageNumber, null);
  });

  t.test("chunkText: empty text produces zero chunks", () => {
    assert.deepEqual(chunkText("   "), []);
  });

  t.test("chunkText: long text is split into multiple chunks within the size budget", () => {
    const longText = `${MARKER} ${"sentence filler content. ".repeat(100)}`;
    const chunks = chunkText(longText);
    assert.ok(chunks.length > 1, "a long document must be split into more than one chunk");
    for (const c of chunks) assert.ok(c.text.length <= 1300, "no chunk should wildly exceed the target size");
  });

  t.test("computeContentHash: identical text always hashes identically; different text never collides", () => {
    const a = computeContentHash("exact same content");
    const b = computeContentHash("exact same content");
    const c = computeContentHash("different content");
    assert.equal(a, b);
    assert.notEqual(a, c);
  });

  t.test("createAndProcessDocument: a parse error creates a failed document, never a fake 'ready' one", async () => {
    const userId = testUserId();
    const result = await withoutGemini(() =>
      createAndProcessDocument(userId, { fileName: `${MARKER}.doc`, mimeType: "application/msword", sizeBytes: 100, dataBase64: null, extractedText: null, parseError: "Legacy format not supported." }),
    );
    assert.ok(result.ok && !result.duplicate);
    try {
      if (result.ok && !result.duplicate) {
        assert.equal(result.document.status, "failed");
        const row = await prisma.document.findUnique({ where: { id: result.document.id } });
        assert.equal(row?.error, "Legacy format not supported.");
      }
    } finally {
      if (result.ok && !result.duplicate) await prisma.document.delete({ where: { id: result.document.id } });
    }
  });

  t.test("createAndProcessDocument: real text is chunked, indexed, and marked ready with a real page count", async () => {
    const userId = testUserId();
    const text = `-- Page 1 --\n${MARKER} Photosynthesis converts light energy into chemical energy.\n\n-- Page 2 --\n${MARKER} Chlorophyll absorbs red and blue light.`;
    const result = await withoutGemini(() =>
      createAndProcessDocument(userId, { fileName: `${MARKER} Biology.pdf`, mimeType: "application/pdf", sizeBytes: 500, dataBase64: null, extractedText: text, parseError: null }),
    );
    assert.ok(result.ok && !result.duplicate);
    try {
      if (result.ok && !result.duplicate) {
        assert.equal(result.document.status, "ready");
        const row = await prisma.document.findUnique({ where: { id: result.document.id }, include: { chunks: true } });
        assert.equal(row?.pageCount, 2);
        assert.equal(row?.chunks.length, 2);
        assert.deepEqual(row?.chunks.map((c) => c.embedding), [[], []], "embedding stays empty when Gemini isn't available — never a fabricated vector");
      }
    } finally {
      if (result.ok && !result.duplicate) await prisma.document.delete({ where: { id: result.document.id } });
    }
  });

  t.test("createAndProcessDocument: uploading the same text twice is detected as a duplicate, no second row created", async () => {
    const userId = testUserId();
    const text = `${MARKER} unique duplicate-check content, no other test shares this exact string.`;
    const first = await withoutGemini(() =>
      createAndProcessDocument(userId, { fileName: `${MARKER} A.txt`, mimeType: "text/plain", sizeBytes: 50, dataBase64: null, extractedText: text, parseError: null }),
    );
    assert.ok(first.ok && !first.duplicate);
    try {
      const second = await withoutGemini(() =>
        createAndProcessDocument(userId, { fileName: `${MARKER} A-renamed.txt`, mimeType: "text/plain", sizeBytes: 50, dataBase64: null, extractedText: text, parseError: null }),
      );
      assert.ok(second.ok);
      if (second.ok) {
        assert.equal(second.duplicate, true);
        if (second.duplicate) assert.equal(second.existingDocumentId, first.ok && !first.duplicate ? first.document.id : null);
      }
      const count = await prisma.document.count({ where: { userId, extractedText: text } });
      assert.equal(count, 1, "exactly one row must exist — duplicate upload must never create a second");
    } finally {
      if (first.ok && !first.duplicate) await prisma.document.delete({ where: { id: first.document.id } });
    }
  });

  t.test("retryDocumentProcessing: refuses a document with no saved extracted text", async () => {
    const userId = testUserId();
    const doc = await prisma.document.create({
      data: { userId, fileName: `${MARKER} NoText.doc`, mimeType: "application/msword", sizeBytes: 10, contentHash: computeContentHash(`${MARKER}-notext-${Date.now()}`), status: "failed", error: "unsupported" },
    });
    try {
      const result = await retryDocumentProcessing(userId, doc.id);
      assert.equal(result.ok, false);
    } finally {
      await prisma.document.delete({ where: { id: doc.id } });
    }
  });

  t.test("retryDocumentProcessing: re-indexes and restores a ready status", async () => {
    const userId = testUserId();
    const text = `${MARKER} retry content about volcanoes and tectonic plates.`;
    const created = await withoutGemini(() =>
      createAndProcessDocument(userId, { fileName: `${MARKER} Retry.txt`, mimeType: "text/plain", sizeBytes: 50, dataBase64: null, extractedText: text, parseError: null }),
    );
    assert.ok(created.ok && !created.duplicate);
    if (!created.ok || created.duplicate) return;
    try {
      await prisma.documentChunk.deleteMany({ where: { documentId: created.document.id } });
      await prisma.document.update({ where: { id: created.document.id }, data: { status: "failed", error: "simulated corruption" } });

      const retried = await withoutGemini(() => retryDocumentProcessing(userId, created.document.id));
      assert.equal(retried.ok, true);
      const row = await prisma.document.findUnique({ where: { id: created.document.id }, include: { chunks: true } });
      assert.equal(row?.status, "ready");
      assert.equal(row?.error, null);
      assert.ok(row && row.chunks.length > 0, "chunks must be rebuilt by retry");
    } finally {
      await prisma.document.delete({ where: { id: created.document.id } });
    }
  });

  t.test("searchDocuments: finds the real matching chunk with a correct document name + page citation", async () => {
    const userId = testUserId();
    const text = `-- Page 1 --\nIntroduction, nothing relevant here.\n\n-- Page 2 --\n${MARKER} The mitochondria is the powerhouse of the cell.`;
    const created = await withoutGemini(() =>
      createAndProcessDocument(userId, { fileName: `${MARKER} CellBio.pdf`, mimeType: "application/pdf", sizeBytes: 300, dataBase64: null, extractedText: text, parseError: null }),
    );
    assert.ok(created.ok && !created.duplicate);
    if (!created.ok || created.duplicate) return;
    try {
      const result = await withoutGemini(() => searchDocuments(userId, "mitochondria powerhouse cell"));
      assert.equal(result.mode, "keyword");
      assert.ok(result.results.length > 0, "must find the real matching chunk");
      assert.equal(result.results[0].documentName, `${MARKER} CellBio.pdf`);
      assert.equal(result.results[0].pageNumber, 2, "citation must point to the real page the match came from");

      const logged = await prisma.searchQuery.findFirst({ where: { userId, query: "mitochondria powerhouse cell" }, orderBy: { createdAt: "desc" } });
      assert.ok(logged, "a real search must be logged for the dashboard's recent-searches figure");
    } finally {
      await prisma.document.delete({ where: { id: created.document.id } });
      await prisma.searchQuery.deleteMany({ where: { userId, query: "mitochondria powerhouse cell" } });
    }
  });

  t.test("searchDocuments: a query matching nothing returns an empty result, never a fabricated passage", async () => {
    const userId = testUserId();
    const result = await withoutGemini(() => searchDocuments(userId, `${MARKER}-nonsense-query-xyz-that-matches-nothing-real`));
    assert.deepEqual(result.results, []);
  });

  t.test("searchDocuments: scoping to one documentId never returns chunks from a different document", async () => {
    const userId = testUserId();
    const sharedWord = `${MARKER}ShareMarker`;
    const docA = await withoutGemini(() =>
      createAndProcessDocument(userId, { fileName: `${MARKER} ScopeA.txt`, mimeType: "text/plain", sizeBytes: 50, dataBase64: null, extractedText: `Topic about ${sharedWord} in document A.`, parseError: null }),
    );
    const docB = await withoutGemini(() =>
      createAndProcessDocument(userId, { fileName: `${MARKER} ScopeB.txt`, mimeType: "text/plain", sizeBytes: 50, dataBase64: null, extractedText: `Topic about ${sharedWord} in document B.`, parseError: null }),
    );
    assert.ok(docA.ok && !docA.duplicate && docB.ok && !docB.duplicate);
    if (!docA.ok || docA.duplicate || !docB.ok || docB.duplicate) return;
    try {
      const result = await withoutGemini(() => searchDocuments(userId, sharedWord, { documentId: docA.document.id }));
      assert.ok(result.results.every((r) => r.documentId === docA.document.id), "scoped search must never leak results from another document");
    } finally {
      await prisma.document.delete({ where: { id: docA.document.id } });
      await prisma.document.delete({ where: { id: docB.document.id } });
      await prisma.searchQuery.deleteMany({ where: { userId, query: sharedWord } });
    }
  });

  t.test("getKnowledgeDashboardSummary: counts reflect real saved rows", async () => {
    const userId = testUserId();
    const created = await withoutGemini(() =>
      createAndProcessDocument(userId, { fileName: `${MARKER} Dashboard.txt`, mimeType: "text/plain", sizeBytes: 20, dataBase64: null, extractedText: `${MARKER} dashboard summary content`, parseError: null }),
    );
    assert.ok(created.ok && !created.duplicate);
    if (!created.ok || created.duplicate) return;
    try {
      const before = await getKnowledgeDashboardSummary(userId);
      assert.ok(before.totalDocuments >= 1);
      assert.ok(before.readyCount >= 1);
      assert.ok(before.recentDocuments.some((d) => d.fileName === `${MARKER} Dashboard.txt`));
    } finally {
      await prisma.document.delete({ where: { id: created.document.id } });
    }
  });

  t.test("inferLinks: connects a document to a goal/subject it genuinely mentions", async () => {
    const userId = testUserId();
    const subjectName = `${MARKER}Chemistry`;
    const goalName = `${MARKER}PassExam`;
    const subject = await prisma.subject.create({ data: { userId, name: subjectName } });
    const goal = await prisma.goal.create({ data: { userId, title: goalName, category: "academic" } });
    const created = await withoutGemini(() =>
      createAndProcessDocument(userId, { fileName: `${MARKER} Notes.txt`, mimeType: "text/plain", sizeBytes: 60, dataBase64: null, extractedText: `Revision notes for ${subjectName} to help ${goalName}.`, parseError: null }),
    );
    assert.ok(created.ok && !created.duplicate);
    if (!created.ok || created.duplicate) return;
    try {
      await inferLinks(userId);
      const connections = await getRelevantConnections(userId, "document", created.document.id);
      assert.ok(connections.some((c) => c.source.type === "subject" || c.target.type === "subject"), "document must link to the subject it mentions");
      assert.ok(connections.some((c) => c.source.type === "goal" || c.target.type === "goal"), "document must link to the goal it mentions");
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId, OR: [{ sourceId: created.document.id, sourceType: "document" }, { targetId: created.document.id, targetType: "document" }] } });
      await prisma.document.delete({ where: { id: created.document.id } });
      await prisma.goal.delete({ where: { id: goal.id } });
      await prisma.subject.delete({ where: { id: subject.id } });
    }
  });

  t.test("AI tool ownership: a user's knowledge tools can never read or search another user's documents", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const foreign = await withoutGemini(() =>
      createAndProcessDocument(otherUserId, { fileName: `${MARKER} Foreign.txt`, mimeType: "text/plain", sizeBytes: 40, dataBase64: null, extractedText: `${MARKER} secret foreign content unique_token_zzz`, parseError: null }),
    );
    assert.ok(foreign.ok && !foreign.duplicate);
    if (!foreign.ok || foreign.duplicate) return;
    try {
      const tools = createAiraTools(userId);
      const chunks = await callTool<{ ok: boolean }>(tools.get_document_chunks, { documentId: foreign.document.id });
      assert.equal(chunks.ok, false, "must not return another user's document chunks");

      const search = await withoutGemini(() => callTool<{ results: unknown[] }>(tools.search_documents, { query: "unique_token_zzz" }));
      assert.equal(search.results.length, 0, "search must never surface another user's document content");

      const list = await callTool<{ documents: { id: number }[] }>(tools.get_documents, {});
      assert.ok(!list.documents.some((d) => d.id === foreign.document.id), "get_documents must never list another user's document");
    } finally {
      await prisma.document.delete({ where: { id: foreign.document.id } });
    }
  });
}
