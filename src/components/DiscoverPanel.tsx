"use client";

import { useEffect, useRef, useState } from "react";

type Item = {
  id: number;
  interestLabel: string;
  title: string;
  source: string;
  url: string;
  description: string | null;
  imageUrl: string | null;
  category: string | null;
  publishedAt: string | null;
  saved: boolean;
};

type Act = (id: number, action: "save" | "unsave" | "dismiss" | "not_interested") => void;

const FALLBACK_GRADIENTS = [
  "from-accent-sage/30 to-accent-lavender/20",
  "from-accent-lavender/30 to-accent-sage/15",
  "from-accent-sage/20 to-accent-lavender/30",
];

function hashIndex(s: string, n: number): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % n;
}

function FallbackArt({ category }: { category: string | null }) {
  const label = category ?? "AIRA";
  const gradient = FALLBACK_GRADIENTS[hashIndex(label, FALLBACK_GRADIENTS.length)];
  return (
    <div className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br ${gradient} text-center`}>
      <CompassGlyph />
      <span className="px-2 text-sm font-medium uppercase tracking-wide text-foreground/50">{label}</span>
    </div>
  );
}

function CompassGlyph() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-foreground/40">
      <circle cx="12" cy="12" r="10" />
      <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
    </svg>
  );
}

function Thumb({ item, className }: { item: Item; className: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={`overflow-hidden rounded-2xl bg-background ${className}`}>
      {item.imageUrl && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- external, unknown-dimension source images
        <img
          src={item.imageUrl}
          alt=""
          onError={() => setBroken(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <FallbackArt category={item.category} />
      )}
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-card-border bg-card">
      <div className="aspect-[16/10] w-full animate-pulse bg-background" />
      <div className="space-y-2 p-4">
        <div className="h-3 w-16 animate-pulse rounded bg-background" />
        <div className="h-4 w-full animate-pulse rounded bg-background" />
        <div className="h-3 w-3/4 animate-pulse rounded bg-background" />
      </div>
    </div>
  );
}

function Card({ item, onAct }: { item: Item; onAct: Act }) {
  return (
    <div className="group overflow-hidden rounded-2xl border border-card-border bg-card transition-shadow duration-300 hover:shadow-[0_8px_30px_-8px_rgba(110,127,191,0.35)]">
      <Thumb item={item} className="aspect-[16/10] w-full" />
      <div className="space-y-2 p-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-accent-sage">{item.category ?? item.interestLabel}</span>
          <span className="text-[11px] text-muted">{item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "undated"}</span>
        </div>
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="block text-[15px] font-medium leading-snug hover:underline">
          {item.title}
        </a>
        {item.description && <p className="line-clamp-2 text-sm text-muted">{item.description}</p>}
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-muted">{item.source}</span>
          <div className="flex items-center gap-3">
            <button onClick={() => onAct(item.id, item.saved ? "unsave" : "save")} className="text-xs text-accent-sage hover:underline">
              {item.saved ? "Saved" : "Save"}
            </button>
            <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-accent-sage hover:underline">
              Read More →
            </a>
          </div>
        </div>
        <div className="flex gap-3 pt-1 text-[11px] text-muted">
          <button onClick={() => onAct(item.id, "dismiss")} className="hover:text-foreground">Dismiss</button>
          <button onClick={() => onAct(item.id, "not_interested")} className="hover:text-red-500">Not interested</button>
        </div>
      </div>
    </div>
  );
}

function FeaturedSkeleton() {
  return (
    <div className="grid overflow-hidden rounded-2xl border border-card-border bg-card sm:grid-cols-2">
      <div className="aspect-video animate-pulse bg-background sm:aspect-auto" />
      <div className="space-y-3 p-6">
        <div className="h-3 w-24 animate-pulse rounded bg-background" />
        <div className="h-6 w-full animate-pulse rounded bg-background" />
        <div className="h-6 w-2/3 animate-pulse rounded bg-background" />
        <div className="h-4 w-full animate-pulse rounded bg-background" />
      </div>
    </div>
  );
}

function FeaturedCard({ item, onAct }: { item: Item; onAct: Act }) {
  return (
    <div className="group grid overflow-hidden rounded-2xl border border-card-border bg-card sm:grid-cols-2">
      <Thumb item={item} className="aspect-video sm:aspect-auto" />
      <div className="flex flex-col justify-center gap-3 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium uppercase tracking-wide text-accent-sage">{item.category ?? item.interestLabel}</span>
          <span className="text-xs text-muted">{item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "undated"}</span>
        </div>
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="block text-xl font-semibold leading-snug hover:underline sm:text-2xl">
          {item.title}
        </a>
        {item.description && <p className="line-clamp-3 text-sm text-muted">{item.description}</p>}
        <div className="flex items-center gap-4 pt-1">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white"
          >
            Read More
          </a>
          <button onClick={() => onAct(item.id, item.saved ? "unsave" : "save")} className="text-sm text-accent-sage hover:underline">
            {item.saved ? "Saved" : "Save for later"}
          </button>
          <span className="text-xs text-muted">{item.source}</span>
        </div>
      </div>
    </div>
  );
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h2 className="text-base font-semibold">{children}</h2>;
}

const EXPLORE_BATCH = 8;

export default function DiscoverPanel() {
  const [items, setItems] = useState<Item[]>([]);
  const [myInterests, setMyInterests] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noInterests, setNoInterests] = useState(false);
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | "all">("all");
  const [query, setQuery] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [exploreCount, setExploreCount] = useState(EXPLORE_BATCH);
  const sentinelRef = useRef<HTMLDivElement>(null);

  async function load(force = false) {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [feedRes, interestsRes] = await Promise.all([
        fetch(`/api/discover${force ? "?force=1" : ""}`),
        fetch("/api/interests"),
      ]);
      const data = await feedRes.json();
      const interestRows: { label: string }[] = await interestsRes.json();
      if (!feedRes.ok) throw new Error(data.error ?? "Couldn't load discoveries");
      setItems(data.items);
      setMyInterests(interestRows.map((i) => i.label));
      setNoInterests(data.noInterests);
      setFailedSources(data.failedSources ?? []);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    load(false);
  }, []);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setExploreCount((c) => c + EXPLORE_BATCH);
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [items.length]);

  async function act(id: number, action: "save" | "unsave" | "dismiss" | "not_interested") {
    await fetch("/api/discover/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    setItems((prev) =>
      action === "dismiss" || action === "not_interested"
        ? prev.filter((i) => i.id !== id)
        : prev.map((i) => (i.id === id ? { ...i, saved: action === "save" } : i)),
    );
  }

  const categories = [...new Set(items.map((i) => i.category ?? i.interestLabel))];

  const filtered = items.filter((i) => {
    if (activeCategory !== "all" && (i.category ?? i.interestLabel) !== activeCategory) return false;
    if (query.trim() && !i.title.toLowerCase().includes(query.trim().toLowerCase())) return false;
    return true;
  });

  const featured = filtered[0];
  const latest = filtered.slice(1, 5);
  const recommended = filtered.slice(5, 9);
  const exploreAll = filtered.slice(9);
  const explore = exploreAll.slice(0, exploreCount);

  if (noInterests) {
    return (
      <div className="rounded-2xl border border-card-border bg-card p-10 text-center text-sm text-muted">
        No interests selected yet. Add some in Settings to get personalized discoveries.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <p className="text-sm text-muted">
        {myInterests.length > 0
          ? `Fresh picks based on ${myInterests.slice(0, 3).join(", ")}${myInterests.length > 3 ? ", and more" : ""}.`
          : "Add interests in Settings to personalize this feed."}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveCategory("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${activeCategory === "all" ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "border border-card-border text-muted hover:text-foreground"}`}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setActiveCategory(c)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${activeCategory === c ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "border border-card-border text-muted hover:text-foreground"}`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your feed…"
            className="rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm"
          />
          <button
            onClick={() => load(true)}
            disabled={refreshing}
            className="shrink-0 rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background disabled:opacity-50"
          >
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      {lastUpdated && <p className="text-xs text-muted">Last updated {lastUpdated.toLocaleTimeString()}</p>}
      {failedSources.length > 0 && (
        <p className="text-xs text-yellow-600">Couldn&apos;t reach: {failedSources.join(", ")} — showing what&apos;s available.</p>
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}

      {loading ? (
        <div className="space-y-8">
          <FeaturedSkeleton />
          <div className="grid gap-5 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-card-border bg-card p-10 text-center text-sm text-muted">
          Nothing here right now. Try Refresh or a different category.
        </div>
      ) : (
        <>
          {featured && (
            <section className="space-y-3">
              <SectionHeading>Featured Story</SectionHeading>
              <FeaturedCard item={featured} onAct={act} />
            </section>
          )}

          {latest.length > 0 && (
            <section className="space-y-3">
              <SectionHeading>Latest Discoveries</SectionHeading>
              <div className="grid gap-5 sm:grid-cols-2">
                {latest.map((item) => (
                  <Card key={item.id} item={item} onAct={act} />
                ))}
              </div>
            </section>
          )}

          {recommended.length > 0 && (
            <section className="space-y-3">
              <SectionHeading>Recommended for You</SectionHeading>
              <div className="grid gap-5 sm:grid-cols-2">
                {recommended.map((item) => (
                  <Card key={item.id} item={item} onAct={act} />
                ))}
              </div>
            </section>
          )}

          {exploreAll.length > 0 && (
            <section className="space-y-3">
              <SectionHeading>Explore More</SectionHeading>
              <div className="grid gap-5 sm:grid-cols-2">
                {explore.map((item) => (
                  <Card key={item.id} item={item} onAct={act} />
                ))}
              </div>
              {exploreCount < exploreAll.length && (
                <div ref={sentinelRef} className="flex justify-center py-4">
                  <span className="text-xs text-muted">Loading more…</span>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
