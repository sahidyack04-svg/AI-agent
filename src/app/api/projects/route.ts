import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { getProjectsWithProgress, createProject, PROJECT_STATUSES, type ProjectStatus } from "@/lib/projects";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status");
    const status = statusParam && (PROJECT_STATUSES as readonly string[]).includes(statusParam) ? (statusParam as ProjectStatus) : undefined;
    const projects = await getProjectsWithProgress(userId, status);
    return Response.json({ projects });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      name?: string;
      description?: string;
      category?: string;
      technologies?: string;
      objective?: string;
      expectedOutcome?: string;
      targetDate?: string;
      milestones?: { title: string; description?: string; targetDate?: string }[];
    };
    const name = body.name?.trim();
    if (!name) return Response.json({ error: "name is required" }, { status: 400 });

    const project = await createProject(userId, {
      name,
      description: body.description?.trim() || undefined,
      category: body.category?.trim() || undefined,
      technologies: body.technologies?.trim() || undefined,
      objective: body.objective?.trim() || undefined,
      expectedOutcome: body.expectedOutcome?.trim() || undefined,
      targetDate: body.targetDate ? new Date(body.targetDate) : undefined,
      milestones: body.milestones
        ?.filter((m) => m.title?.trim())
        .map((m) => ({ title: m.title.trim(), description: m.description?.trim() || undefined, targetDate: m.targetDate ? new Date(m.targetDate) : undefined })),
    });
    return Response.json({ project });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
