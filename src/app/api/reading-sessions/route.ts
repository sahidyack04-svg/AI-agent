import { prisma } from "@/lib/db";
import { localDateKey, parseDateKey } from "@/lib/dateKey";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const dateKey = searchParams.get("date");
    const bookId = searchParams.get("bookId");

    const sessions = await prisma.readingSession.findMany({
      where: {
        userId,
        date: dateKey ? parseDateKey(dateKey) : undefined,
        bookId: bookId ? Number(bookId) : undefined,
      },
      orderBy: { date: "desc" },
      include: { book: { select: { title: true } } },
    });
    return Response.json(sessions);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { bookId?: number; minutes?: number; pagesRead?: number; dateKey?: string };

    if (!body.bookId) return Response.json({ error: "bookId is required" }, { status: 400 });
    const minutes = typeof body.minutes === "number" && body.minutes > 0 ? Math.round(body.minutes) : 0;
    const pagesRead = typeof body.pagesRead === "number" && body.pagesRead > 0 ? Math.round(body.pagesRead) : null;
    if (minutes === 0 && !pagesRead) {
      return Response.json({ error: "Log at least a duration or pages read" }, { status: 400 });
    }

    const book = await prisma.book.findFirst({ where: { id: body.bookId, userId } });
    if (!book) return Response.json({ error: "Book not found" }, { status: 404 });

    const date = parseDateKey(body.dateKey ?? localDateKey());

    const [session] = await prisma.$transaction(
      [
        prisma.readingSession.create({ data: { userId, bookId: book.id, date, minutes, pagesRead } }),
        prisma.book.update({
          where: { id: book.id },
          data: pagesRead ? { currentPage: book.currentPage + pagesRead } : {},
        }),
      ],
      // Neon's serverless driver can take longer than Prisma's 5s default to
      // establish its first connection after the database has been idle.
      { maxWait: 10_000, timeout: 20_000 },
    );

    return Response.json(session);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
