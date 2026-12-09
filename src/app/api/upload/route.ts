import { parseFile, MAX_FILE_BYTES } from "@/lib/fileParsing";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request) {
  try {
    await requireUserId();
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

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const result = await parseFile(buffer, file.name, file.type);

  return Response.json({
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: file.size,
    extractedText: result.text,
    truncated: result.truncated,
    isImage: result.isImage,
    dataBase64: result.isImage ? buffer.toString("base64") : null,
    error: result.error,
    notes: result.notes,
  });
}
