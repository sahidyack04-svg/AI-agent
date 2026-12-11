import { addSkillActivity, SKILL_ACTIVITY_KINDS, type SkillActivityKind } from "@/lib/skills";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const skillId = Number(id);
    if (!skillId) return Response.json({ error: "invalid id" }, { status: 400 });

    const body = (await req.json()) as { title?: string; kind?: SkillActivityKind; minutes?: number; notes?: string };
    const title = body.title?.trim();
    if (!title) return Response.json({ error: "title is required" }, { status: 400 });
    const kind = body.kind && (SKILL_ACTIVITY_KINDS as readonly string[]).includes(body.kind) ? body.kind : undefined;

    const result = await addSkillActivity(userId, skillId, { title, kind, minutes: body.minutes, notes: body.notes });
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ activity: result.activity });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
