import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

const STATUSES = ["reading", "completed", "paused"] as const;

export async function GET() {
  try {
    const userId = await requireUserId();
    const books = await prisma.book.findMany({
      where: { userId },
      orderBy: [{ status: "asc" }, { startedAt: "desc" }],
      include: { sessions: { orderBy: { date: "desc" }, take: 1 } },
    });
    return Response.json(books);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      title?: string;
      author?: string;
      totalPages?: number;
      dailyTargetMinutes?: number;
    };

    const title = body.title?.trim();
    if (!title) return Response.json({ error: "title is required" }, { status: 400 });

    const book = await prisma.book.create({
      data: {
        userId,
        title,
        author: body.author?.trim() || null,
        totalPages: typeof body.totalPages === "number" && body.totalPages > 0 ? Math.round(body.totalPages) : null,
        dailyTargetMinutes:
          typeof body.dailyTargetMinutes === "number" && body.dailyTargetMinutes > 0 ? Math.round(body.dailyTargetMinutes) : null,
      },
    });
    return Response.json(book);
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
      title?: string;
      author?: string | null;
      totalPages?: number | null;
      currentPage?: number;
      dailyTargetMinutes?: number | null;
      status?: (typeof STATUSES)[number];
    };
    if (!body.id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.book.findFirst({ where: { id: body.id, userId } });
    if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

    const data: Record<string, unknown> = {};
    if (typeof body.title === "string" && body.title.trim()) data.title = body.title.trim();
    if (body.author !== undefined) data.author = body.author?.trim() || null;
    if (body.totalPages !== undefined) data.totalPages = typeof body.totalPages === "number" && body.totalPages > 0 ? Math.round(body.totalPages) : null;
    if (typeof body.currentPage === "number" && body.currentPage >= 0) data.currentPage = Math.round(body.currentPage);
    if (body.dailyTargetMinutes !== undefined) {
      data.dailyTargetMinutes = typeof body.dailyTargetMinutes === "number" && body.dailyTargetMinutes > 0 ? Math.round(body.dailyTargetMinutes) : null;
    }

    let justCompleted = false;
    if (body.status && STATUSES.includes(body.status)) {
      justCompleted = body.status === "completed" && existing.status !== "completed";
      data.status = body.status;
      data.completedAt = body.status === "completed" ? new Date() : null;
    }

    const book = await prisma.book.update({ where: { id: body.id }, data });
    return Response.json({ ...book, justCompleted });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.book.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    await prisma.book.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
