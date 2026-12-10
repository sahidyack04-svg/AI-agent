import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { confirmLink, rejectLink, deleteLink } from "@/lib/intelligenceGraph";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const linkId = Number(id);
    if (!linkId) return Response.json({ error: "invalid id" }, { status: 400 });

    const body = (await req.json()) as { action?: "confirm" | "reject" };
    if (body.action !== "confirm" && body.action !== "reject") {
      return Response.json({ error: "action must be 'confirm' or 'reject'" }, { status: 400 });
    }

    const ok = body.action === "confirm" ? await confirmLink(userId, linkId) : await rejectLink(userId, linkId);
    if (!ok) return Response.json({ error: "Connection not found" }, { status: 404 });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const linkId = Number(id);
    if (!linkId) return Response.json({ error: "invalid id" }, { status: 400 });

    const ok = await deleteLink(userId, linkId);
    if (!ok) return Response.json({ ok: true, alreadyDeleted: true });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
