import { prisma } from "@/lib/db";
import { normalizeMemoryCategory, upsertMemory } from "@/lib/memoryStore";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim().toLowerCase();
    const category = searchParams.get("category");

    const entries = await prisma.memoryEntry.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
    const filtered = entries.filter((e) => {
      const matchesQuery = !q || e.label.toLowerCase().includes(q) || e.content.toLowerCase().includes(q);
      const matchesCategory = !category || category === "all" || e.category === category;
      return matchesQuery && matchesCategory;
    });
    return Response.json(filtered);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      label?: string;
      content?: string;
      pinned?: boolean;
      category?: string;
      source?: "user_explicit" | "ai_inferred";
      confidence?: number;
    };
    const label = body.label?.trim();
    const content = body.content?.trim();
    if (!label || !content) {
      return Response.json({ error: "label and content are required" }, { status: 400 });
    }

    const result = await upsertMemory(userId, {
      label,
      content,
      pinned: body.pinned,
      category: body.category,
      source: body.source,
      confidence: body.confidence,
    });

    return Response.json({ entry: result, deduped: result.wasUpdate });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      id?: number;
      label?: string;
      content?: string;
      pinned?: boolean;
      category?: string;
    };
    if (!body.id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.memoryEntry.findFirst({ where: { id: body.id, userId } });
    if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

    const data: Record<string, unknown> = {};
    if (body.label?.trim()) data.label = body.label.trim();
    if (body.content?.trim()) data.content = body.content.trim();
    if (typeof body.pinned === "boolean") data.pinned = body.pinned;
    if (body.category) data.category = normalizeMemoryCategory(body.category);

    const entry = await prisma.memoryEntry.update({ where: { id: body.id }, data });
    return Response.json(entry);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    if (searchParams.get("all") === "true") {
      const { count } = await prisma.memoryEntry.deleteMany({ where: { userId } });
      return Response.json({ ok: true, deletedCount: count });
    }
    const id = Number(searchParams.get("id"));
    if (!id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.memoryEntry.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    await prisma.memoryEntry.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
