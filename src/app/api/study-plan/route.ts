import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const items = await prisma.studyPlanItem.findMany({
      where: {
        userId,
        scheduledDate: {
          gte: from ? new Date(from) : undefined,
          lte: to ? new Date(to) : undefined,
        },
      },
      orderBy: { scheduledDate: "asc" },
      include: {
        subject: { select: { name: true } },
        chapter: { select: { name: true } },
        topic: { select: { name: true } },
      },
    });
    // Priority is a string ("high"/"medium"/"low"), not alphabetically meaningful — sort by rank
    // within each date instead (date already ascending from the query).
    items.sort((a, b) => {
      const dateDiff = a.scheduledDate.getTime() - b.scheduledDate.getTime();
      if (dateDiff !== 0) return dateDiff;
      return (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
    });
    return Response.json(items);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
