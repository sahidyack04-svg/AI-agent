"use client";

import { useEffect, useState } from "react";
import { getDailyQuote } from "@/lib/dailyQuotes";

function CornerSprig({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      aria-hidden
      width="34"
      height="34"
      viewBox="0 0 34 34"
      fill="none"
      className="absolute top-2 opacity-70"
      style={{ left: flip ? undefined : 8, right: flip ? 8 : undefined, transform: flip ? "scaleX(-1)" : undefined }}
    >
      <path d="M4 30C14 24 19 16 17 5" stroke="var(--muted-gold)" strokeWidth="1" strokeLinecap="round" />
      <ellipse cx="14" cy="14" rx="4.5" ry="2.4" fill="var(--muted-gold)" opacity="0.6" transform="rotate(35 14 14)" />
      <ellipse cx="8" cy="22" rx="4" ry="2.1" fill="var(--accent-sage)" opacity="0.55" transform="rotate(10 8 22)" />
    </svg>
  );
}

export default function DailyQuoteCard() {
  const [quote, setQuote] = useState<{ text: string; author: string | null } | null>(null);

  useEffect(() => {
    setQuote(getDailyQuote());
  }, []);

  if (!quote) return null;

  return (
    <div className="glass-panel rounded-[14px] border border-card-border bg-card p-4">
      <p className="mb-3 text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-gold">
        Today&apos;s Inspiration
      </p>
      <div className="parchment-surface relative overflow-hidden px-6 py-5">
        <CornerSprig />
        <CornerSprig flip />
        <p
          className="mx-auto max-w-lg text-center font-serif text-base italic leading-relaxed"
          style={{ color: "var(--parchment-ink)" }}
        >
          <span aria-hidden className="mr-1 text-muted-gold">&ldquo;</span>
          {quote.text}
          <span aria-hidden className="ml-1 text-muted-gold">&rdquo;</span>
        </p>
        <p className="mt-2.5 text-center text-xs" style={{ color: "var(--parchment-ink-muted)" }}>
          — {quote.author ?? "AIRA Daily Inspiration"}
        </p>
      </div>
    </div>
  );
}
