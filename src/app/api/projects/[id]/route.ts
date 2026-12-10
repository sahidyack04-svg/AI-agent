import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { getProjectDetails, updateProject, PROJECT_STATUSES, type ProjectStatus } from "@/lib/projects";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const projectId = Number(id);
    if (!projectId) return Response.json({ error: "invalid id" }, { status: 400 });

    const project = await getProjectDetails(userId, projectId);
    if (!project) return Response.json({ error: "Project not found" }, { status: 404 });
    return Response.json({ project });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

// No DELETE route exists for a whole project on purpose — project data is
// never deleted, only archived via PATCH { status: "archived" }.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const projectId = Number(id);
    if (!projectId) return Response.json({ error: "invalid id" }, { status: 400 });

    const body = (await req.json()) as {
      name?: string;
      description?: string | null;
      category?: string | null;
      technologies?: string | null;
      objective?: string | null;
      expectedOutcome?: string | null;
      status?: ProjectStatus;
      targetDate?: string | null;
    };

    const patch: Record<string, unknown> = {};
    if (body.name?.trim()) patch.name = body.name.trim();
    if (body.description !== undefined) patch.description = body.description?.trim() || null;
    if (body.category !== undefined) patch.category = body.category?.trim() || null;
    if (body.technologies !== undefined) patch.technologies = body.technologies?.trim() || null;
    if (body.objective !== undefined) patch.objective = body.objective?.trim() || null;
    if (body.expectedOutcome !== undefined) patch.expectedOutcome = body.expectedOutcome?.trim() || null;
    if (body.status && (PROJECT_STATUSES as readonly string[]).includes(body.status)) patch.status = body.status;
    if (body.targetDate !== undefined) patch.targetDate = body.targetDate ? new Date(body.targetDate) : null;

    const result = await updateProject(userId, projectId, patch);
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ project: result.project });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
