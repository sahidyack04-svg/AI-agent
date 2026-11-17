export const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_EXTRACTED_CHARS = 12000; // keeps the local 3B model's context usable

export const SUPPORTED_MIME_HINTS: Record<string, string> = {
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/msword": "doc",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.ms-powerpoint": "ppt",
  "image/png": "image",
  "image/jpeg": "image",
};

export type ParseResult = {
  text: string | null;
  truncated: boolean;
  isImage: boolean;
  error: string | null;
};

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

export async function parseFile(buffer: Buffer, fileName: string, mimeType: string): Promise<ParseResult> {
  const kind = kindFromNameOrMime(fileName, mimeType);

  try {
    if (kind === "image") {
      return { text: null, truncated: false, isImage: true, error: null };
    }

    if (kind === "doc" || kind === "ppt") {
      return {
        text: null,
        truncated: false,
        isImage: false,
        error: `Legacy .${kind} binary format isn't supported for text extraction. Please re-save as .${
          kind === "doc" ? "docx" : "pptx"
        } or .pdf and re-upload.`,
      };
    }

    if (kind === "txt" || kind === "csv") {
      const { text, truncated } = clamp(buffer.toString("utf-8"));
      return { text, truncated, isImage: false, error: null };
    }

    if (kind === "pdf") {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: buffer });
      const result = await parser.getText();
      const { text, truncated } = clamp(result.text.trim());
      return { text, truncated, isImage: false, error: null };
    }

    if (kind === "docx") {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer });
      const { text, truncated } = clamp(result.value.trim());
      return { text, truncated, isImage: false, error: null };
    }

    if (kind === "xlsx" || kind === "xls") {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const parts = workbook.SheetNames.map((name) => {
        const sheet = workbook.Sheets[name];
        return `Sheet: ${name}\n${XLSX.utils.sheet_to_csv(sheet)}`;
      });
      const { text, truncated } = clamp(parts.join("\n\n"));
      return { text, truncated, isImage: false, error: null };
    }

    if (kind === "pptx") {
      const raw = await extractPptxText(buffer);
      const { text, truncated } = clamp(raw.trim());
      return { text, truncated, isImage: false, error: null };
    }

    return {
      text: null,
      truncated: false,
      isImage: false,
      error: `Unsupported file type (${mimeType || kind || "unknown"}).`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to parse file";
    return { text: null, truncated: false, isImage: false, error: msg };
  }
}
