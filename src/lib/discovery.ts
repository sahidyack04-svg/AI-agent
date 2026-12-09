import Parser from "rss-parser";
import { feedsForInterest } from "@/lib/discoverySources";
import { prisma } from "@/lib/db";

type FeedItem = {
  title?: string;
  link?: string;
  isoDate?: string;
  pubDate?: string;
  content?: string;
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

const OG_IMAGE_TIMEOUT_MS = 4000;
// How many image-less items per interest get a real network lookup per refresh —
// bounded so a stale-cache refresh across many interests doesn't balloon in latency.
const OG_IMAGE_LOOKUP_BUDGET = 6;
const OG_IMAGE_CONCURRENCY = 3;

/**
 * Resolves the genuine article image for a link that has no RSS-embedded image, by
 * fetching the article page itself and reading its og:image/twitter:image meta tag.
 * Deliberately NOT used for news.google.com links (see shouldResolveImage below) —
 * Google's own redirect/interstitial page was verified (empirically, across distinct
 * articles) to expose one fixed generic image rather than a real per-article photo,
 * which would violate "never reuse one photo across unrelated stories". This only
 * runs against the real publisher's own page, where og:image is genuinely per-article.
 * Returns null (never a guess) if the page can't be fetched or has no such tag.
 */
async function resolveArticleImage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(OG_IMAGE_TIMEOUT_MS),
      // A browser-like UA avoids being reflexively blocked by sites that reject
      // unlabelled bot traffic — this only ever reads a public <meta> tag, the same
      // thing link-preview/unfurl features in chat apps do.
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const match =
      html.match(/<meta[^>]+(?:property|name)=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i) ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image(?::secure_url)?["']/i) ??
      html.match(/<meta[^>]+(?:property|name)=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);
    if (!match) return null;
    const raw = decodeEntities(match[1]);
    try {
      return new URL(raw, res.url).toString();
    } catch {
      return null;
    }
  } catch {
    return null; // timed out, network error, or blocked — honestly give up, caller falls back to subject art
  }
}

function shouldResolveImage(url: string): boolean {
  try {
    // Excludes news.google.com — see resolveArticleImage's comment on why.
    return new URL(url).hostname !== "news.google.com";
  } catch {
    return false;
  }
}

/** Fills in missing images for the first `budget` image-less items, with bounded concurrency. */
async function fillMissingImages(items: RawDiscoveryItem[], budget: number): Promise<void> {
  const targets = items.filter((i) => !i.imageUrl && shouldResolveImage(i.url)).slice(0, budget);
  let next = 0;
  async function worker() {
    while (next < targets.length) {
      const item = targets[next++];
      item.imageUrl = await resolveArticleImage(item.url);
    }
  }
  await Promise.all(Array.from({ length: Math.min(OG_IMAGE_CONCURRENCY, targets.length) }, worker));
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
            imageUrl: extractImage(entry["content:encoded"]) ?? extractImage(entry.content),
          });
        }
      } catch {
        failedSources.push(source.label);
      }
    }),
  );

  items.sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0));
  await fillMissingImages(items, OG_IMAGE_LOOKUP_BUDGET);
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
