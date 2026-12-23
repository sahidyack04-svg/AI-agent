"use client";

import { useEffect, useState } from "react";

const PETAL_COLORS = ["var(--accent-lavender)", "var(--accent-champagne)", "var(--accent-sage)", "var(--muted-gold)"];

function seededItems(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    left: (i * 37) % 100,
    delay: ((i * 0.37) % 1.4).toFixed(2),
    duration: (2.4 + ((i * 0.53) % 1.6)).toFixed(2),
    size: 6 + (i % 4) * 2,
    color: PETAL_COLORS[i % PETAL_COLORS.length],
  }));
}

const PETALS = seededItems(16);
const SPARKLES = seededItems(14);

/** Dependency-free sparkle + petal celebration, shown transiently in local
 * state only when a book transitions to completed (see `justCompleted` from
 * PATCH /api/books) — never persisted, so it never replays on page load. */
export default function CelebrationOverlay({ title, onClose }: { title: string; onClose: () => void }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const id = setTimeout(() => setVisible(false), 3200);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!visible) {
      const id = setTimeout(onClose, 300);
      return () => clearTimeout(id);
    }
  }, [visible, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden transition-opacity duration-300"
      style={{ opacity: visible ? 1 : 0, pointerEvents: visible ? "auto" : "none" }}
      onClick={() => setVisible(false)}
    >
      <div className="absolute inset-0 bg-[rgba(23,19,41,0.45)]" />

      {PETALS.map((p, i) => (
        <span
          key={`petal-${i}`}
          className="animate-petal-fall absolute top-0 rounded-[2px]"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 1.4,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            borderRadius: "40% 60% 60% 40%",
          }}
        />
      ))}

      {SPARKLES.map((s, i) => (
        <span
          key={`sparkle-${i}`}
          className="animate-sparkle-pop absolute"
          style={{
            left: `${(s.left + 20) % 100}%`,
            top: `${(i * 23) % 80 + 10}%`,
            animationDelay: `${s.delay}s`,
            animationDuration: "1.1s",
          }}
        >
          <svg width={s.size + 6} height={s.size + 6} viewBox="0 0 24 24" fill={s.color}>
            <path d="M12 0l2 10 10 2-10 2-2 10-2-10-10-2 10-2Z" />
          </svg>
        </span>
      ))}

      <div className="relative z-10 rounded-2xl border border-card-border bg-card px-8 py-6 text-center shadow-xl">
        <p className="font-serif text-2xl italic text-foreground">Book completed!</p>
        <p className="mt-1 text-sm text-text-secondary">You finished &ldquo;{title}&rdquo; — well done.</p>
        <button
          onClick={() => setVisible(false)}
          className="mt-4 rounded-full bg-dark-sage px-4 py-1.5 text-sm font-medium text-white"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
