"use client";

import { useEffect, useMemo, useState } from "react";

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

function CategoryPill({ category }: { category: string | null }) {
  if (!category) return null;
  return (
    <span className="rounded-full bg-gradient-to-r from-accent-blue to-accent-violet px-2 py-0.5 text-[10px] font-medium text-white">
      {category}
    </span>
  );
}

function FallbackArt({ category }: { category: string | null }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-accent-blue/25 to-accent-violet/25">
      <span className="text-xs text-muted">{category ?? "AIRA"}</span>
    </div>
  );
}

function Thumb({ item, className }: { item: Item; className: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={`overflow-hidden rounded-xl bg-background ${className}`}>
      {item.imageUrl && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- external, unknown-dimension source images
        <img
          src={item.imageUrl}
          alt=""
          onError={() => setBroken(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <FallbackArt category={item.category} />
      )}
    </div>
  );
}

function Card({ item, onAct }: { item: Item; onAct: (id: number, action: "save" | "unsave" | "dismiss" | "not_interested") => void }) {
  return (
    <div className="group overflow-hidden rounded-2xl border border-card-border bg-card transition-shadow hover:shadow-[0_0_24px_-4px_rgba(91,139,255,0.35)]">
      <Thumb item={item} className="aspect-video w-full" />
      <div className="p-3">
        <div className="flex items-center gap-2">
          <CategoryPill category={item.category} />
          <span className="text-[11px] text-muted">
            {item.source} · {item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "undated"}
          </span>
        </div>
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="mt-1.5 block text-sm font-medium leading-snug hover:underline">
          {item.title}
        </a>
        {item.description && <p className="mt-1 line-clamp-2 text-xs text-muted">{item.description}</p>}
        <p className="mt-1.5 text-[10px] text-muted" title="Why am I seeing this?">
          Because you&apos;re interested in {item.interestLabel}
        </p>
        <div className="mt-2 flex items-center justify-between">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-gradient-to-br from-accent-blue to-accent-violet px-3 py-1 text-xs font-medium text-white"
          >
            Read More
          </a>
          <div className="flex gap-2 text-xs">
            <button onClick={() => onAct(item.id, item.saved ? "unsave" : "save")} className="text-accent-blue hover:underline">
              {item.saved ? "Saved" : "Save"}
            </button>
            <button onClick={() => onAct(item.id, "dismiss")} className="text-muted hover:text-foreground">
              Dismiss
            </button>
            <button onClick={() => onAct(item.id, "not_interested")} className="text-muted hover:text-red-500">
              Not interested
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeaturedCard({ item, onAct }: { item: Item; onAct: (id: number, action: "save" | "unsave" | "dismiss" | "not_interested") => void }) {
  return (
    <div className="group grid overflow-hidden rounded-2xl border border-card-border bg-card sm:grid-cols-2">
      <Thumb item={item} className="aspect-video sm:aspect-auto" />
      <div className="flex flex-col justify-center p-5">
        <div className="flex items-center gap-2">
          <CategoryPill category={item.category} />
          <span className="text-xs text-muted">
            {item.source} · {item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "undated"}
          </span>
        </div>
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="mt-2 block text-lg font-semibold leading-snug hover:underline">
          {item.title}
        </a>
        {item.description && <p className="mt-2 line-clamp-3 text-sm text-muted">{item.description}</p>}
        <div className="mt-3 flex items-center gap-3">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-gradient-to-br from-accent-blue to-accent-violet px-4 py-1.5 text-sm font-medium text-white"
          >
            Read More
          </a>
          <button onClick={() => onAct(item.id, item.saved ? "unsave" : "save")} className="text-sm text-accent-blue hover:underline">
            {item.saved ? "Saved" : "Save for later"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DiscoverPanel() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noInterests, setNoInterests] = useState(false);
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const [activeFilter, setActiveFilter] = useState<string | "all" | "saved">("all");
  const [query, setQuery] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  async function load(force = false) {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/discover${force ? "?force=1" : ""}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't load discoveries");
      setItems(data.items);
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

  const interests = useMemo(() => [...new Set(items.map((i) => i.interestLabel))], [items]);

  const visible = items.filter((i) => {
    if (activeFilter === "saved" && !i.saved) return false;
    if (activeFilter !== "all" && activeFilter !== "saved" && i.interestLabel !== activeFilter) return false;
    if (query.trim() && !i.title.toLowerCase().includes(query.trim().toLowerCase())) return false;
    return true;
  });

  const showSections = activeFilter === "all" && !query.trim();
  const featured = showSections ? visible[0] : null;
  const latest = showSections ? visible.slice(1, 5) : [];
  const byInterest: [string, Item[]][] = [];
  if (showSections) {
    const groups = new Map<string, Item[]>();
    for (const item of visible.slice(5)) {
      const list = groups.get(item.interestLabel) ?? [];
      list.push(item);
      groups.set(item.interestLabel, list);
    }
    byInterest.push(...groups.entries());
  }

  if (loading) {
    return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading discoveries…</div>;
  }

  if (noInterests) {
    return (
      <div className="rounded-2xl border border-card-border bg-card p-6 text-center text-sm text-muted">
        No interests selected yet. Add some in Settings to get personalized discoveries.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setActiveFilter("all")}
            className={`rounded-full px-3 py-1 text-xs ${activeFilter === "all" ? "bg-gradient-to-br from-accent-blue to-accent-violet text-white" : "border border-card-border text-muted"}`}
          >
            All
          </button>
          <button
            onClick={() => setActiveFilter("saved")}
            className={`rounded-full px-3 py-1 text-xs ${activeFilter === "saved" ? "bg-gradient-to-br from-accent-blue to-accent-violet text-white" : "border border-card-border text-muted"}`}
          >
            Saved
          </button>
          {interests.map((i) => (
            <button
              key={i}
              onClick={() => setActiveFilter(i)}
              className={`rounded-full px-3 py-1 text-xs ${activeFilter === i ? "bg-gradient-to-br from-accent-blue to-accent-violet text-white" : "border border-card-border text-muted"}`}
            >
              {i}
            </button>
          ))}
        </div>
        <button
          onClick={() => load(true)}
          disabled={refreshing}
          className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background disabled:opacity-50"
        >
          {refreshing ? "Refreshing…" : "Refresh feed"}
        </button>
      </div>

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search your feed…"
        className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm"
      />

      {lastUpdated && <p className="text-xs text-muted">Last updated {lastUpdated.toLocaleTimeString()}</p>}
      {failedSources.length > 0 && (
        <p className="text-xs text-yellow-600">Couldn&apos;t reach: {failedSources.join(", ")} — showing what&apos;s available.</p>
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 text-center text-sm text-muted">
          Nothing here right now. Try Refresh or a different filter.
        </div>
      ) : showSections ? (
        <div className="space-y-8">
          {featured && (
            <section>
              <h2 className="mb-2 text-sm font-medium text-muted">Featured Story</h2>
              <FeaturedCard item={featured} onAct={act} />
            </section>
          )}
          {latest.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-medium text-muted">Latest Discoveries</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {latest.map((item) => (
                  <Card key={item.id} item={item} onAct={act} />
                ))}
              </div>
            </section>
          )}
          {byInterest.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-medium text-muted">Based on Your Interests</h2>
              <div className="space-y-4">
                {byInterest.map(([interest, group]) => (
                  <div key={interest}>
                    <p className="mb-1.5 text-xs text-muted">{interest}</p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {group.slice(0, 4).map((item) => (
                        <Card key={item.id} item={item} onAct={act} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <section>
          <h2 className="mb-2 text-sm font-medium text-muted">{activeFilter === "saved" ? "Saved" : "Explore More"}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {visible.map((item) => (
              <Card key={item.id} item={item} onAct={act} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
