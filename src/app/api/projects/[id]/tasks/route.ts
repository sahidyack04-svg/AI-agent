import { createProjectTask, updateProjectTask, TASK_STATUSES, TASK_PRIORITIES, type ProjectTaskStatus, type ProjectTaskPriority } from "@/lib/projects";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const projectId = Number(id);
    if (!projectId) return Response.json({ error: "invalid project id" }, { status: 400 });

    const body = (await req.json()) as {
      title?: string;
      description?: string;
      milestoneId?: number;
      priority?: ProjectTaskPriority;
      dependsOnTaskId?: number;
    };
    const title = body.title?.trim();
    if (!title) return Response.json({ error: "title is required" }, { status: 400 });
    const priority = body.priority && (TASK_PRIORITIES as readonly string[]).includes(body.priority) ? body.priority : undefined;

    const result = await createProjectTask(userId, projectId, {
      title,
      description: body.description?.trim() || undefined,
      milestoneId: body.milestoneId,
      priority,
      dependsOnTaskId: body.dependsOnTaskId,
    });
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ task: result.task });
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

    const body = (await req.json()) as {
      taskId?: number;
      title?: string;
      status?: ProjectTaskStatus;
      priority?: ProjectTaskPriority;
      blockedReason?: string | null;
      milestoneId?: number | null;
    };
    if (!body.taskId) return Response.json({ error: "taskId is required" }, { status: 400 });

    const patch: Record<string, unknown> = {};
    if (body.title?.trim()) patch.title = body.title.trim();
    if (body.status && (TASK_STATUSES as readonly string[]).includes(body.status)) patch.status = body.status;
    if (body.priority && (TASK_PRIORITIES as readonly string[]).includes(body.priority)) patch.priority = body.priority;
    if (body.blockedReason !== undefined) patch.blockedReason = body.blockedReason?.trim() || null;
    if (body.milestoneId !== undefined) patch.milestoneId = body.milestoneId;

    const result = await updateProjectTask(userId, body.taskId, patch);
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });

    // Defense-in-depth: updateProjectTask already scopes by userId, but this
    // route is nested under a specific projectId in the URL — make sure the
    // task actually belongs to THIS project, not just this user's any project.
    if (result.task.projectId !== projectId) return Response.json({ error: "Task does not belong to this project" }, { status: 404 });

    return Response.json({ task: result.task });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
