import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { createLink, getUserGraph, getRelevantConnections, ENTITY_TYPES, LINK_RELATIONS, type EntityType, type LinkRelation } from "@/lib/intelligenceGraph";

// With no query params: the full dashboard graph (unchanged, existing behavior).
// With entityType+entityId: connections touching just that one entity — used
// by the Project detail view's "Connections" tab.
export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const entityType = searchParams.get("entityType");
    const entityId = Number(searchParams.get("entityId"));

    if (entityType && entityId) {
      if (!ENTITY_TYPES.includes(entityType as EntityType)) {
        return Response.json({ error: `entityType must be one of: ${ENTITY_TYPES.join(", ")}` }, { status: 400 });
      }
      const edges = await getRelevantConnections(userId, entityType as EntityType, entityId);
      return Response.json({ edges });
    }

    const edges = await getUserGraph(userId);
    return Response.json({ edges });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      sourceType?: string;
      sourceId?: number;
      targetType?: string;
      targetId?: number;
      relation?: string;
      reason?: string;
    };

    if (!ENTITY_TYPES.includes(body.sourceType as EntityType) || !ENTITY_TYPES.includes(body.targetType as EntityType)) {
      return Response.json({ error: `sourceType/targetType must be one of: ${ENTITY_TYPES.join(", ")}` }, { status: 400 });
    }
    if (!body.sourceId || !body.targetId) {
      return Response.json({ error: "sourceId and targetId are required" }, { status: 400 });
    }
    const relation = body.relation && LINK_RELATIONS.includes(body.relation as LinkRelation) ? (body.relation as LinkRelation) : undefined;

    const result = await createLink(userId, {
      sourceType: body.sourceType as EntityType,
      sourceId: body.sourceId,
      targetType: body.targetType as EntityType,
      targetId: body.targetId,
      relation,
      reason: body.reason,
    });
    if (!result.ok) return Response.json({ error: result.error }, { status: 404 });
    return Response.json({ id: result.id });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
