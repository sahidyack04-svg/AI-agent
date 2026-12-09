export type FeedSource = { url: string; label: string };

// Google News RSS search needs no API key/signup and works for any topic, so it's
// the universal source. A couple of categories also get a verified authoritative
// feed on top (Hacker News for programming, NASA's own feed for space).
function googleNews(query: string): FeedSource {
  const params = new URLSearchParams({ q: query, hl: "en-US", gl: "US", ceid: "US:en" });
  return { url: `https://news.google.com/rss/search?${params}`, label: "Google News" };
}

export const INTEREST_CATALOG = [
  "Programming and Software Development",
  "Artificial Intelligence and Machine Learning",
  "Robotics and Technology",
  "Space, Astronomy and NASA",
  "Science and Research",
  "Sports and Fitness",
  "Art, Drawing and Design",
  "Music and Entertainment",
  "Business and Entrepreneurship",
  "Gaming",
  "Photography and Video Editing",
  "Nature and Environment",
  "Education and Learning",
  "Career Opportunities and Scholarships",
  "Current Affairs and World News",
] as const;

// Direct-publisher feeds (not Google News) so these categories get real per-article
// images — either embedded directly in the feed, or resolved from the article's own
// og:image (see resolveArticleImage in discovery.ts; only works for a real publisher
// URL, which is why Google News itself is deliberately excluded from this list).
const EXTRA_FEEDS: Record<string, FeedSource[]> = {
  "Programming and Software Development": [{ url: "https://hnrss.org/frontpage", label: "Hacker News" }],
  "Artificial Intelligence and Machine Learning": [
    { url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", label: "The Verge" },
  ],
  "Space, Astronomy and NASA": [{ url: "https://www.nasa.gov/feed/", label: "NASA" }],
  "Photography and Video Editing": [{ url: "https://petapixel.com/feed/", label: "PetaPixel" }],
  "Art, Drawing and Design": [{ url: "https://www.thisiscolossal.com/feed/", label: "Colossal" }],
  "Sports and Fitness": [{ url: "http://feeds.bbci.co.uk/sport/rss.xml", label: "BBC Sport" }],
  Gaming: [{ url: "https://feeds.ign.com/ign/all", label: "IGN" }],
  "Nature and Environment": [{ url: "https://news.mongabay.com/feed/", label: "Mongabay" }],
};

export function feedsForInterest(interest: string): FeedSource[] {
  return [...(EXTRA_FEEDS[interest] ?? []), googleNews(interest)];
}

const CATEGORY_LABELS: Record<string, string> = {
  "Programming and Software Development": "Technology",
  "Artificial Intelligence and Machine Learning": "AI",
  "Robotics and Technology": "Robotics",
  "Space, Astronomy and NASA": "Space",
  "Science and Research": "Science",
  "Sports and Fitness": "Sports",
  "Art, Drawing and Design": "Art",
  "Music and Entertainment": "Entertainment",
  "Business and Entrepreneurship": "Business",
  Gaming: "Gaming",
  "Photography and Video Editing": "Photography",
  "Nature and Environment": "Nature",
  "Education and Learning": "Education",
  "Career Opportunities and Scholarships": "Careers",
  "Current Affairs and World News": "World News",
};

export function categoryForInterest(interest: string): string {
  return CATEGORY_LABELS[interest] ?? interest;
}
