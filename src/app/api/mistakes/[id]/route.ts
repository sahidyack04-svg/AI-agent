import { getMistakeById, updateMistakeNotes, setMistakeReviewed, setMistakeReviewStatus, deleteMistake } from "@/lib/mistakes";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);
    const mistake = await getMistakeById(userId, id);
    if (!mistake) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json(mistake);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);
    const body = (await req.json()) as { notes?: string | null; reviewed?: boolean; reviewStatus?: "unresolved" | "resolved" };

    let updated = null;
    if ("notes" in body) updated = await updateMistakeNotes(userId, id, body.notes ?? null);
    if (typeof body.reviewed === "boolean") updated = await setMistakeReviewed(userId, id, body.reviewed);
    if (body.reviewStatus === "unresolved" || body.reviewStatus === "resolved") {
      updated = await setMistakeReviewStatus(userId, id, body.reviewStatus);
    }

    if (updated === null) {
      const existing = await getMistakeById(userId, id);
      if (!existing) return Response.json({ error: "Not found" }, { status: 404 });
      return Response.json({ error: "No valid field to update (notes, reviewed, reviewStatus)" }, { status: 400 });
    }
    return Response.json(updated);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);
    const deleted = await deleteMistake(userId, id);
    if (!deleted) return Response.json({ ok: true, alreadyDeleted: true });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
