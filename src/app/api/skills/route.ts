import { createSkill, getSkillsWithProgress, SKILL_STATUSES, type SkillStatus } from "@/lib/skills";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status");
    const status = statusParam && (SKILL_STATUSES as readonly string[]).includes(statusParam) ? (statusParam as SkillStatus) : undefined;
    const skills = await getSkillsWithProgress(userId, status);
    return Response.json({ skills });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { name?: string; category?: string; targetLevel?: string };
    const name = body.name?.trim();
    if (!name) return Response.json({ error: "name is required" }, { status: 400 });
    const result = await createSkill(userId, { name, category: body.category?.trim() || undefined, targetLevel: body.targetLevel?.trim() || undefined });
    return Response.json({ skill: result.skill, deduped: result.deduped });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
