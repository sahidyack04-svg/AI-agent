import Parser from "rss-parser";
import { feedsForInterest } from "@/lib/discoverySources";
import { prisma } from "@/lib/db";

type FeedItem = {
  title?: string;
  link?: string;
  isoDate?: string;
  pubDate?: string;
  contentSnippet?: string;
  "content:encoded"?: string;
  "content:encodedSnippet"?: string;
};

const parser: Parser<unknown, FeedItem> = new Parser({ timeout: 10000 });

export type RawDiscoveryItem = {
  title: string;
  source: string;
  url: string;
  publishedAt: Date | null;
  description: string | null;
  imageUrl: string | null;
};

export type FetchInterestResult = {
  items: RawDiscoveryItem[];
  failedSources: string[];
};

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#8230;/g, "…")
    .replace(/&#39;/g, "'");
}

// Google News RSS titles are suffixed with " - Publisher Name".
function splitGoogleNewsTitle(title: string, fallbackSource: string): { title: string; source: string } {
  const idx = title.lastIndexOf(" - ");
  if (fallbackSource !== "Google News" || idx === -1) return { title, source: fallbackSource };
  return { title: title.slice(0, idx), source: title.slice(idx + 3) || fallbackSource };
}

function extractImage(html: string | undefined): string | null {
  if (!html) return null;
  const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return match ? decodeEntities(match[1]) : null;
}

function extractDescription(entry: FeedItem, title: string): string | null {
  const raw = entry.contentSnippet || entry["content:encodedSnippet"] || "";
  const snippet = decodeEntities(raw).replace(/\s+/g, " ").trim();
  if (!snippet || snippet.length < 20) return null;
  if (snippet.toLowerCase().startsWith(title.toLowerCase().slice(0, 30))) return null; // not a real distinct summary
  return snippet.length > 180 ? `${snippet.slice(0, 180)}…` : snippet;
}

export async function fetchInterestFeed(interest: string): Promise<FetchInterestResult> {
  const sources = feedsForInterest(interest);
  const items: RawDiscoveryItem[] = [];
  const failedSources: string[] = [];

  await Promise.all(
    sources.map(async (source) => {
      try {
        const feed = await parser.parseURL(source.url);
        for (const entry of feed.items ?? []) {
          if (!entry.link || !entry.title) continue;
          const { title, source: resolvedSource } = splitGoogleNewsTitle(entry.title, source.label);
          items.push({
            title,
            source: resolvedSource,
            url: entry.link,
            publishedAt: entry.isoDate ? new Date(entry.isoDate) : entry.pubDate ? new Date(entry.pubDate) : null,
            description: extractDescription(entry, title),
            imageUrl: extractImage(entry["content:encoded"]),
          });
        }
      } catch {
        failedSources.push(source.label);
      }
    }),
  );

  items.sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0));
  return { items, failedSources };
}

/** Builds a short WhatsApp-friendly digest from the already-cached discovery feed. */
export async function buildDiscoveryDigestText(): Promise<string> {
  const items = await prisma.discoveryItem.findMany({
    where: { dismissed: false, notInterested: false },
    orderBy: { publishedAt: "desc" },
    take: 5,
  });

  if (items.length === 0) {
    return "AIRA couldn't find fresh discoveries today — check the Discover for Me tab later.";
  }

  const lines = items.map((i) => `• ${i.title} (${i.source}) — ${i.url}`);
  return `Your daily discoveries:\n${lines.join("\n")}`;
}
