import { getSkillDetails, updateSkill, SKILL_STATUSES, type SkillStatus } from "@/lib/skills";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const skillId = Number(id);
    if (!skillId) return Response.json({ error: "invalid id" }, { status: 400 });
    const skill = await getSkillDetails(userId, skillId);
    if (!skill) return Response.json({ error: "Skill not found" }, { status: 404 });
    return Response.json({ skill });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const skillId = Number(id);
    if (!skillId) return Response.json({ error: "invalid id" }, { status: 400 });

    const body = (await req.json()) as { status?: SkillStatus; targetLevel?: string | null; category?: string | null };
    const patch: Record<string, unknown> = {};
    if (body.status && (SKILL_STATUSES as readonly string[]).includes(body.status)) patch.status = body.status;
    if (body.targetLevel !== undefined) patch.targetLevel = body.targetLevel;
    if (body.category !== undefined) patch.category = body.category;

    const result = await updateSkill(userId, skillId, patch);
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ skill: result.skill });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
