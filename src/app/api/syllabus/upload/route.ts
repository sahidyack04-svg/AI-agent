import { parseFile, MAX_FILE_BYTES } from "@/lib/fileParsing";
import { extractSyllabusStructure, transcribeImage } from "@/lib/ollama";
import { diffSyllabusStructure } from "@/lib/syllabusDiff";
import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }

  const form = await req.formData();
  const file = form.get("file");

  if (!(file instanceof File)) {
    return Response.json({ error: "No file provided" }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return Response.json(
      { error: `File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Limit is 15 MB.` },
      { status: 413 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const parsed = await parseFile(buffer, file.name, file.type);

  if (parsed.error) {
    return Response.json({ error: parsed.error }, { status: 422 });
  }

  let text = parsed.text;
  const notes = [...parsed.notes];
  // OCR (real, deterministic) already ran inside parseFile for images. Only fall back
  // to the vision model if OCR genuinely found nothing — not as the default path.
  if (parsed.isImage && !text) {
    try {
      text = await transcribeImage(userId, buffer.toString("base64"), "a syllabus page");
      if (text) notes.push("Text was read using AIRA's vision model, not OCR — double-check it carefully against the original image.");
    } catch {
      return Response.json({ error: "Couldn't read the image. Try a clearer photo, or enter the syllabus manually." }, { status: 422 });
    }
  }

  if (!text || !text.trim()) {
    return Response.json({ error: "No readable text was found in this file.", notes }, { status: 422 });
  }

  const structure = await extractSyllabusStructure(text);

  const upload = await prisma.syllabusUpload.create({
    data: {
      userId,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      extractedText: text,
      status: structure ? "needs_review" : "failed",
      parseNotes: [...notes, ...(structure?.unclearNotes ?? [])].join("; ") || null,
    },
  });

  if (!structure) {
    return Response.json({
      uploadId: upload.id,
      structure: null,
      rawText: text,
      notes,
      error: "Couldn't reliably identify subjects/chapters from this file. Review the raw text below and enter the syllabus manually.",
    });
  }

  const diff = await diffSyllabusStructure(userId, structure);

  return Response.json({ uploadId: upload.id, structure, rawText: text, diff, notes, error: null });
}
