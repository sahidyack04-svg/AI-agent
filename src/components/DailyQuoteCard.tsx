"use client";

import { useEffect, useState } from "react";
import { getDailyQuote } from "@/lib/dailyQuotes";

function CornerSpark({ flip = false }: { flip?: boolean }) {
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
      <path d="M17 4v8M17 22v8M4 17h8M22 17h8" stroke="var(--muted-gold)" strokeWidth="0.9" strokeLinecap="round" opacity="0.6" />
      <circle cx="17" cy="17" r="2.4" fill="var(--accent-sage)" opacity="0.5" />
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
      <div className="mist-surface relative overflow-hidden px-6 py-5">
        <CornerSpark />
        <CornerSpark flip />
        <p className="mx-auto max-w-lg text-center font-serif text-base italic leading-relaxed text-foreground">
          <span aria-hidden className="mr-1 text-muted-gold">&ldquo;</span>
          {quote.text}
          <span aria-hidden className="ml-1 text-muted-gold">&rdquo;</span>
        </p>
        <p className="mt-2.5 text-center text-xs text-text-secondary">
          — {quote.author ?? "AIRA Daily Inspiration"}
        </p>
      </div>
    </div>
  );
}
