export const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_EXTRACTED_CHARS = 12000; // keeps the local 3B model's context usable
const MAX_OCR_PAGES = 10; // cap per-page scanned-PDF OCR cost; reported honestly if exceeded
const OCR_TIMEOUT_MS = 25000; // tesseract has no native abort signal — race + terminate the worker instead
export const PARSE_TIMEOUT_MS = 45000; // overall budget for parseFile, enforced by the caller so a stuck OCR/parse never hangs a request forever

export const SUPPORTED_MIME_HINTS: Record<string, string> = {
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/csv": "csv",
  "text/markdown": "md",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/msword": "doc",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.ms-powerpoint": "ppt",
  "image/png": "image",
  "image/jpeg": "image",
  "image/webp": "image",
};

export type ParseResult = {
  text: string | null;
  truncated: boolean;
  isImage: boolean;
  error: string | null;
  notes: string[]; // honest, non-fatal observations (e.g. "page 3 appears scanned")
};

/**
 * Real local OCR via tesseract.js — the deterministic engine used for images and for
 * PDF pages that extract as empty/near-empty text (likely scanned). Never the small
 * local LLM for this: OCR is a mechanical task tesseract does reliably and the LLM does not.
 */
async function ocrImageBuffer(buffer: Buffer): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng");
  const timeout = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error("OCR timed out")), OCR_TIMEOUT_MS);
  });
  try {
    const { data } = await Promise.race([worker.recognize(buffer), timeout]);
    return data.text.trim();
  } finally {
    // terminate() can itself hang on a worker stuck mid-recognize; never let
    // cleanup be the thing that leaves the request open after a timeout.
    await Promise.race([worker.terminate(), new Promise((r) => setTimeout(r, 3000))]).catch(() => {});
  }
}

function kindFromNameOrMime(fileName: string, mimeType: string): string {
  if (SUPPORTED_MIME_HINTS[mimeType]) return SUPPORTED_MIME_HINTS[mimeType];
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return ext;
}

function clamp(text: string): { text: string; truncated: boolean } {
  if (text.length <= MAX_EXTRACTED_CHARS) return { text, truncated: false };
  return { text: text.slice(0, MAX_EXTRACTED_CHARS), truncated: true };
}

async function extractPptxText(buffer: Buffer): Promise<string> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);
  const slideFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml/)?.[1] ?? 0);
      return na - nb;
    });

  const slides: string[] = [];
  for (const file of slideFiles) {
    const xml = await zip.files[file].async("string");
    const texts = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]);
    slides.push(texts.join(" "));
  }
  return slides.map((s, i) => `Slide ${i + 1}: ${s}`).join("\n\n");
}

/**
 * Wraps parseFileInner with an overall timeout so a stuck step (OCR, a pathological
 * PDF, a slow disk) can never hang the request forever — the caller gets an honest
 * timeout error instead of an endless loading state.
 */
export async function parseFile(buffer: Buffer, fileName: string, mimeType: string): Promise<ParseResult> {
  const timeout = new Promise<ParseResult>((resolve) => {
    setTimeout(
      () =>
        resolve({
          text: null,
          truncated: false,
          isImage: false,
          error: "This file is taking too long to process (it may be very large, a complex scan, or an unusual format). Try a smaller file, or a clearer photo if it's an image.",
          notes: [],
        }),
      PARSE_TIMEOUT_MS,
    );
  });
  return Promise.race([parseFileInner(buffer, fileName, mimeType), timeout]);
}

async function parseFileInner(buffer: Buffer, fileName: string, mimeType: string): Promise<ParseResult> {
  const kind = kindFromNameOrMime(fileName, mimeType);

  try {
    if (kind === "image") {
      // Real deterministic OCR first — not the small local LLM. If OCR finds nothing
      // useful (diagram, handwriting, very poor scan), the caller falls back to the
      // vision model as a second opinion rather than giving up.
      const ocrText = await ocrImageBuffer(buffer).catch(() => "");
      const { text, truncated } = clamp(ocrText);
      const notes = text ? [] : ["No text could be read from this image automatically — it may be a diagram, handwriting, or low-quality scan."];
      return { text: text || null, truncated, isImage: true, error: null, notes };
    }

    if (kind === "doc" || kind === "ppt") {
      return {
        text: null,
        truncated: false,
        isImage: false,
        error: `Legacy .${kind} binary format isn't supported for text extraction. Please re-save as .${
          kind === "doc" ? "docx" : "pptx"
        } or .pdf and re-upload.`,
        notes: [],
      };
    }

    if (kind === "txt" || kind === "csv" || kind === "md" || kind === "markdown") {
      const { text, truncated } = clamp(buffer.toString("utf-8"));
      return { text, truncated, isImage: false, error: null, notes: [] };
    }

    if (kind === "pdf") {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: buffer });
      try {
        const result = await parser.getText();
        const notes: string[] = [];

        // A page with near-zero extracted text is very likely scanned/image-only —
        // detect it and run real OCR on a screenshot of that specific page, rather
        // than silently returning blank content for it.
        const SCANNED_TEXT_THRESHOLD = 20;
        const scannedPages = result.pages.filter((p) => p.text.trim().length < SCANNED_TEXT_THRESHOLD).map((p) => p.num);
        const ocrByPage = new Map<number, string>();

        if (scannedPages.length > 0) {
          const pagesToOcr = scannedPages.slice(0, MAX_OCR_PAGES);
          if (scannedPages.length > MAX_OCR_PAGES) {
            notes.push(
              `${scannedPages.length} pages appeared to be scanned; only the first ${MAX_OCR_PAGES} were OCR'd automatically to keep processing time reasonable. Pages not covered: ${scannedPages.slice(MAX_OCR_PAGES).join(", ")}.`,
            );
          }
          try {
            const screenshots = await parser.getScreenshot({ partial: pagesToOcr, imageBuffer: true, imageDataUrl: false });
            for (const shot of screenshots.pages) {
              if (!shot.data) continue;
              const ocrText = await ocrImageBuffer(Buffer.from(shot.data)).catch(() => "");
              if (ocrText) ocrByPage.set(shot.pageNumber, ocrText);
              else notes.push(`Page ${shot.pageNumber} appears scanned and OCR could not read any text from it — review it manually.`);
            }
          } catch {
            notes.push(`${pagesToOcr.length} page(s) appeared scanned but could not be rendered for OCR.`);
          }
        }

        const combined = result.pages
          .map((p) => `-- Page ${p.num} --\n${ocrByPage.get(p.num) ?? p.text}`)
          .join("\n\n");
        const { text, truncated } = clamp(combined.trim());
        if (truncated) notes.push(`This document is long — extraction was cut off after ${MAX_EXTRACTED_CHARS} characters to stay within processing limits.`);
        return { text, truncated, isImage: false, error: null, notes };
      } finally {
        await parser.destroy();
      }
    }

    if (kind === "docx") {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer });
      const { text, truncated } = clamp(result.value.trim());
      return { text, truncated, isImage: false, error: null, notes: [] };
    }

    if (kind === "xlsx" || kind === "xls") {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const parts = workbook.SheetNames.map((name) => {
        const sheet = workbook.Sheets[name];
        return `Sheet: ${name}\n${XLSX.utils.sheet_to_csv(sheet)}`;
      });
      const { text, truncated } = clamp(parts.join("\n\n"));
      return { text, truncated, isImage: false, error: null, notes: [] };
    }

    if (kind === "pptx") {
      const raw = await extractPptxText(buffer);
      const { text, truncated } = clamp(raw.trim());
      return { text, truncated, isImage: false, error: null, notes: [] };
    }

    return {
      text: null,
      truncated: false,
      isImage: false,
      error: `Unsupported file type (${mimeType || kind || "unknown"}).`,
      notes: [],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to parse file";
    return { text: null, truncated: false, isImage: false, error: msg, notes: [] };
  }
}
