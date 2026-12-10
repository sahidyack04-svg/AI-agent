import { createProjectMilestone, updateProjectMilestone, MILESTONE_STATUSES, type ProjectMilestoneStatus } from "@/lib/projects";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const projectId = Number(id);
    if (!projectId) return Response.json({ error: "invalid project id" }, { status: 400 });

    const body = (await req.json()) as { title?: string; description?: string; targetDate?: string };
    const title = body.title?.trim();
    if (!title) return Response.json({ error: "title is required" }, { status: 400 });

    const result = await createProjectMilestone(userId, projectId, {
      title,
      description: body.description?.trim() || undefined,
      targetDate: body.targetDate ? new Date(body.targetDate) : undefined,
    });
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ milestone: result.milestone });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const projectId = Number(id);
    if (!projectId) return Response.json({ error: "invalid project id" }, { status: 400 });

    const body = (await req.json()) as { milestoneId?: number; title?: string; description?: string | null; targetDate?: string | null; status?: ProjectMilestoneStatus };
    if (!body.milestoneId) return Response.json({ error: "milestoneId is required" }, { status: 400 });

    const patch: Record<string, unknown> = {};
    if (body.title?.trim()) patch.title = body.title.trim();
    if (body.description !== undefined) patch.description = body.description?.trim() || null;
    if (body.targetDate !== undefined) patch.targetDate = body.targetDate ? new Date(body.targetDate) : null;
    if (body.status && (MILESTONE_STATUSES as readonly string[]).includes(body.status)) patch.status = body.status;

    const result = await updateProjectMilestone(userId, projectId, body.milestoneId, patch);
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ milestone: result.milestone });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
