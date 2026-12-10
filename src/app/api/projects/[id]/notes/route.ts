import { createProjectNote, updateProjectNote, deleteProjectNote, NOTE_KINDS, type ProjectNoteKind } from "@/lib/projects";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

function normalizeKind(value: unknown): ProjectNoteKind {
  return (NOTE_KINDS as readonly string[]).includes(value as string) ? (value as ProjectNoteKind) : "general";
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const projectId = Number(id);
    if (!projectId) return Response.json({ error: "invalid project id" }, { status: 400 });

    const body = (await req.json()) as { kind?: string; title?: string; content?: string };
    const title = body.title?.trim();
    const content = body.content?.trim();
    if (!title || !content) return Response.json({ error: "title and content are required" }, { status: 400 });

    const result = await createProjectNote(userId, projectId, { kind: normalizeKind(body.kind), title, content });
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ note: result.note });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    await params; // projectId is in the path for route grouping only — ownership is enforced per-note in updateProjectNote
    const body = (await req.json()) as { noteId?: number; kind?: string; title?: string; content?: string };
    if (!body.noteId) return Response.json({ error: "noteId is required" }, { status: 400 });

    const patch: Record<string, unknown> = {};
    if (body.kind !== undefined) patch.kind = normalizeKind(body.kind);
    if (body.title?.trim()) patch.title = body.title.trim();
    if (body.content?.trim()) patch.content = body.content.trim();

    const result = await updateProjectNote(userId, body.noteId, patch);
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ note: result.note });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    await params;
    const { searchParams } = new URL(req.url);
    const noteId = Number(searchParams.get("noteId"));
    if (!noteId) return Response.json({ error: "noteId is required" }, { status: 400 });

    const ok = await deleteProjectNote(userId, noteId);
    if (!ok) return Response.json({ ok: true, alreadyDeleted: true });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
