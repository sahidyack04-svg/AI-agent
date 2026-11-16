import { prisma } from "@/lib/db";

export async function GET() {
  const subjects = await prisma.subject.findMany({
    orderBy: { name: "asc" },
    include: {
      chapters: { orderBy: { order: "asc" } },
      scores: { orderBy: { date: "desc" }, take: 10 },
    },
  });
  return Response.json(subjects);
}
