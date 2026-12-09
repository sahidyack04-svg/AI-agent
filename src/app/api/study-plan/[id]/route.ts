import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);
    const body = (await req.json()) as {
      status?: "pending" | "completed" | "skipped";
      scheduledDate?: string;
      recommendedActivity?: string;
      estimatedMinutes?: number;
    };

    const existing = await prisma.studyPlanItem.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

    const data: Record<string, unknown> = {};
    if (typeof body.status === "string") {
      data.status = body.status;
      data.completedAt = body.status === "completed" ? new Date() : null;
    }
    if (typeof body.scheduledDate === "string") {
      data.scheduledDate = new Date(body.scheduledDate);
      data.manuallyEdited = true; // rescheduling is a deliberate user choice — regeneration must never silently undo it
    }
    if (typeof body.recommendedActivity === "string" && body.recommendedActivity.trim()) {
      data.recommendedActivity = body.recommendedActivity.trim();
      data.manuallyEdited = true;
    }
    if (typeof body.estimatedMinutes === "number") data.estimatedMinutes = body.estimatedMinutes;

    const item = await prisma.studyPlanItem.update({ where: { id }, data });
    return Response.json(item);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const id = Number((await params).id);

    const existing = await prisma.studyPlanItem.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    await prisma.studyPlanItem.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
