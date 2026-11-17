import { prisma } from "@/lib/db";
import { fetchInterestFeed } from "@/lib/discovery";
import { categoryForInterest } from "@/lib/discoverySources";

const CACHE_MS = 60 * 60 * 1000; // 1 hour

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const force = searchParams.get("force") === "1";

  const interests = await prisma.interest.findMany();
  if (interests.length === 0) {
    return Response.json({ items: [], failedSources: [], noInterests: true });
  }

  const failedSources: string[] = [];

  await Promise.all(
    interests.map(async (interest) => {
      const newest = await prisma.discoveryItem.findFirst({
        where: { interestLabel: interest.label },
        orderBy: { fetchedAt: "desc" },
      });
      const isStale = !newest || Date.now() - newest.fetchedAt.getTime() > CACHE_MS;
      if (!isStale && !force) return;

      const { items, failedSources: failed } = await fetchInterestFeed(interest.label);
      failedSources.push(...failed);

      for (const item of items.slice(0, 15)) {
        await prisma.discoveryItem
          .upsert({
            where: { url: item.url },
            update: { fetchedAt: new Date() },
            create: {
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
      interestLabel: { in: interests.map((i) => i.label) },
      dismissed: false,
      notInterested: false,
    },
    orderBy: [{ publishedAt: "desc" }],
    take: 60,
  });

  return Response.json({ items, failedSources: [...new Set(failedSources)], noInterests: false });
}
