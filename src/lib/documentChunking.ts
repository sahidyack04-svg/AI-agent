// Splits a document's extracted text into search-sized chunks, preserving
// the real page number when one exists (fileParsing.ts marks PDF pages as
// "-- Page N --") — never a guessed page number for formats with no real
// page concept (txt/docx/xlsx/pptx all come through as one unmarked block).
export type TextChunk = { pageNumber: number | null; order: number; text: string };

const CHUNK_SIZE = 1200; // characters — small enough for focused citations, large enough for real context
const CHUNK_OVERLAP = 150; // keeps a sentence that straddles a chunk boundary readable in both chunks

const PAGE_MARKER = /^-- Page (\d+) --$/;

function splitIntoPages(text: string): { pageNumber: number | null; text: string }[] {
  const lines = text.split("\n");
  const pages: { pageNumber: number | null; text: string }[] = [];
  let currentPage: number | null = null;
  let buffer: string[] = [];

  function flush() {
    const body = buffer.join("\n").trim();
    if (body) pages.push({ pageNumber: currentPage, text: body });
    buffer = [];
  }

  let sawAnyMarker = false;
  for (const line of lines) {
    const match = PAGE_MARKER.exec(line.trim());
    if (match) {
      sawAnyMarker = true;
      flush();
      currentPage = Number(match[1]);
      continue;
    }
    buffer.push(line);
  }
  flush();

  if (!sawAnyMarker) return [{ pageNumber: null, text: text.trim() }];
  return pages;
}

/** Greedy character chunker with overlap — breaks at the nearest paragraph/sentence/space boundary before the hard limit, never mid-word when avoidable. */
function chunkOnePageText(text: string): string[] {
  if (text.length <= CHUNK_SIZE) return text ? [text] : [];

  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + CHUNK_SIZE, text.length);
    if (end < text.length) {
      const slice = text.slice(start, end);
      const breakPoint = Math.max(slice.lastIndexOf("\n\n"), slice.lastIndexOf(". "), slice.lastIndexOf(" "));
      if (breakPoint > CHUNK_SIZE * 0.5) end = start + breakPoint + 1;
    }
    const chunk = text.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= text.length) break;
    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }
  return chunks;
}

export function chunkText(extractedText: string): TextChunk[] {
  const trimmed = extractedText.trim();
  if (!trimmed) return [];

  const pages = splitIntoPages(trimmed);
  const chunks: TextChunk[] = [];
  let order = 0;
  for (const page of pages) {
    for (const text of chunkOnePageText(page.text)) {
      chunks.push({ pageNumber: page.pageNumber, order: order++, text });
    }
  }
  return chunks;
}
