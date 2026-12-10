import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { buildProjectReport } from "@/lib/projects";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const projectId = Number(id);
    if (!projectId) return Response.json({ error: "invalid id" }, { status: 400 });

    const report = await buildProjectReport(userId, projectId);
    if (!report) return Response.json({ error: "Project not found" }, { status: 404 });
    return Response.json({ report });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
