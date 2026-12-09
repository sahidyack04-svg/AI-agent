import { prisma } from "@/lib/db";
import { fetchInterestFeed } from "@/lib/discovery";
import { categoryForInterest } from "@/lib/discoverySources";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

const CACHE_MS = 60 * 60 * 1000; // 1 hour

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const force = searchParams.get("force") === "1";

    const interests = await prisma.interest.findMany({ where: { userId } });
    if (interests.length === 0) {
      return Response.json({ items: [], failedSources: [], noInterests: true });
    }

    const failedSources: string[] = [];

    await Promise.all(
      interests.map(async (interest) => {
        const newest = await prisma.discoveryItem.findFirst({
          where: { userId, interestLabel: interest.label },
          orderBy: { fetchedAt: "desc" },
        });
        const isStale = !newest || Date.now() - newest.fetchedAt.getTime() > CACHE_MS;
        if (!isStale && !force) return;

        const { items, failedSources: failed } = await fetchInterestFeed(interest.label);
        failedSources.push(...failed);

        for (const item of items.slice(0, 15)) {
          await prisma.discoveryItem
            .upsert({
              where: { userId_url: { userId, url: item.url } },
              update: {
                fetchedAt: new Date(),
                title: item.title,
                description: item.description,
                imageUrl: item.imageUrl,
                category: categoryForInterest(interest.label),
              },
              create: {
                userId,
                interestLabel: interest.label,
                title: item.title,
                source: item.source,
                url: item.url,
                publishedAt: item.publishedAt,
                description: item.description,
                imageUrl: item.imageUrl,
                category: categoryForInterest(interest.label),
              },
            })
            .catch(() => {});
        }
      }),
    );

    const items = await prisma.discoveryItem.findMany({
      where: {
        userId,
        interestLabel: { in: interests.map((i) => i.label) },
        dismissed: false,
        notInterested: false,
      },
      orderBy: [{ publishedAt: "desc" }],
      take: 60,
    });

    return Response.json({ items, failedSources: [...new Set(failedSources)], noInterests: false });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
