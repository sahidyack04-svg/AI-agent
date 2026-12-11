import { addSkillResource, deleteSkillResource } from "@/lib/skills";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const skillId = Number(id);
    if (!skillId) return Response.json({ error: "invalid id" }, { status: 400 });

    const body = (await req.json()) as { title?: string; url?: string; notes?: string };
    const title = body.title?.trim();
    if (!title) return Response.json({ error: "title is required" }, { status: 400 });

    const result = await addSkillResource(userId, skillId, { title, url: body.url?.trim() || undefined, notes: body.notes });
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ resource: result.resource });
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
    const resourceId = Number(searchParams.get("resourceId"));
    if (!resourceId) return Response.json({ error: "resourceId is required" }, { status: 400 });
    const ok = await deleteSkillResource(userId, resourceId);
    return Response.json({ ok: true, alreadyDeleted: !ok });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
