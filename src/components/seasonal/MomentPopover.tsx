"use client";

import { useEffect, useState } from "react";
import type { MomentConfig } from "@/lib/seasonalThemes";
import { useSettings } from "@/hooks/useSettings";
import { playCue } from "@/lib/celebrationSound";
import { XIcon } from "@/components/icons";

function SnowGlobe({ onShake }: { onShake: () => void }) {
  const [shaking, setShaking] = useState(false);
  const [burst, setBurst] = useState(0);

  function shake() {
    onShake();
    setShaking(true);
    setBurst((b) => b + 1);
    setTimeout(() => setShaking(false), 650);
  }

  const flakes = Array.from({ length: 14 }, (_, i) => ({
    left: 12 + ((i * 17 + burst * 7) % 76),
    delay: (i * 0.07).toFixed(2),
  }));

  return (
    <div className="flex flex-col items-center gap-2 py-1">
      <button
        type="button"
        onClick={shake}
        aria-label="Shake the snow globe"
        className={`relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-2 ${shaking ? "animate-globe-shake" : ""}`}
        style={{ borderColor: "var(--season-icy-blue)", background: "linear-gradient(180deg, var(--card-secondary), var(--card))" }}
      >
        <svg width="42" height="46" viewBox="0 0 40 44" fill="none">
          <path d="M20 4 10 20h6l-7 10h8l-8 10h22l-8-10h8l-7-10h6L20 4Z" fill="var(--accent-sage)" opacity="0.85" />
          <rect x="17" y="34" width="6" height="6" fill="var(--deep-sage)" />
          <circle cx="20" cy="14" r="1.4" fill="var(--season-champagne-light)" />
          <circle cx="15" cy="24" r="1.3" fill="var(--season-champagne-light)" />
          <circle cx="25" cy="24" r="1.3" fill="var(--season-champagne-light)" />
        </svg>
        {burst > 0 &&
          flakes.map((f, i) => (
            <span
              key={`${burst}-${i}`}
              className="absolute top-2 h-1 w-1 rounded-full"
              style={{ left: `${f.left}%`, background: "var(--season-icy-blue)", animation: `particle-fall 1.5s linear ${f.delay}s 1` }}
            />
          ))}
      </button>
      <p className="text-center text-xs text-text-secondary">Tap the globe for a little snow.</p>
    </div>
  );
}

function DiyaLighting({ onLight }: { onLight: () => void }) {
  const [lit, setLit] = useState<boolean[]>(Array(5).fill(false));
  const allLit = lit.every(Boolean);

  function light(i: number) {
    if (lit[i]) return;
    onLight();
    setLit((prev) => prev.map((v, idx) => (idx === i ? true : v)));
  }

  return (
    <div className="flex flex-col items-center gap-3 py-1">
      <div className="flex gap-1.5">
        {lit.map((isLit, i) => (
          <button
            key={i}
            type="button"
            onClick={() => light(i)}
            aria-label={isLit ? `Diya ${i + 1}, already lit` : `Light diya ${i + 1}`}
            aria-pressed={isLit}
            className="flex h-12 w-9 items-center justify-center rounded-md"
          >
            <svg width="28" height="30" viewBox="0 0 28 30" fill="none">
              <path d="M2 20c0-4 5-6 12-6s12 2 12 6-5 6-12 6-12-2-12-6Z" stroke="var(--season-diya-amber)" strokeWidth="1.3" />
              {isLit && <ellipse cx="14" cy="11" rx="2.6" ry="4.4" fill="var(--season-diya-amber)" className="animate-glow-flicker" />}
            </svg>
          </button>
        ))}
      </div>
      <p className="text-center text-xs text-text-secondary">
        {allLit ? "All lit — happy Diwali." : "Tap each diya to light it."}
      </p>
    </div>
  );
}

function PongalPot({ onPuff }: { onPuff: () => void }) {
  const [puffs, setPuffs] = useState(0);

  function puff() {
    onPuff();
    setPuffs((p) => p + 1);
  }

  return (
    <div className="flex flex-col items-center gap-2 py-1">
      <button type="button" onClick={puff} aria-label="Add a puff of steam" className="relative flex h-24 w-24 items-center justify-center">
        <svg width="56" height="56" viewBox="0 0 64 64" fill="none">
          <path
            d="M14 28c0-2.5 1.8-4.5 4.5-4.5h27c2.7 0 4.5 2 4.5 4.5l-3 20c-.3 2.4-2.3 4.5-5 4.5H22c-2.7 0-4.7-2.1-5-4.5l-3-20Z"
            stroke="var(--season-kolam-gold)"
            strokeWidth="1.6"
          />
          <path d="M24 10c-2.4 3.4 2.2 4.4-.6 8" stroke="var(--season-kolam-gold)" strokeWidth="1.3" strokeLinecap="round" opacity="0.7" className="animate-steam" />
          <path
            d="M32 10c-2.4 3.4 2.2 4.4-.6 8"
            stroke="var(--season-kolam-gold)"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.7"
            className="animate-steam"
            style={{ animationDelay: "0.9s" }}
          />
          <path
            d="M40 10c-2.4 3.4 2.2 4.4-.6 8"
            stroke="var(--season-kolam-gold)"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.7"
            className="animate-steam"
            style={{ animationDelay: "1.8s" }}
          />
        </svg>
        {Array.from({ length: puffs % 4 }).map((_, i) => (
          <span
            key={`${puffs}-${i}`}
            className="absolute top-3 h-2 w-2 rounded-full animate-steam-burst"
            style={{ left: `${34 + i * 7}%`, background: "var(--season-kolam-gold)", opacity: 0.55 }}
          />
        ))}
      </button>
      <p className="text-center text-xs text-text-secondary">Tap the pot for a puff of steam.</p>
    </div>
  );
}

export default function MomentPopover({
  label,
  moment,
  onClose,
}: {
  label: string;
  moment: MomentConfig;
  onClose: () => void;
}) {
  const { settings } = useSettings();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function cue() {
    if (settings.celebrationSoundEnabled) playCue(moment.soundCue);
  }

  return (
    <div
      role="dialog"
      aria-label={`${label} moment`}
      className="seasonal-fade-in fixed bottom-20 right-5 z-20 w-72 rounded-2xl border border-card-border bg-card p-4 shadow-xl"
    >
      <div className="mb-1 flex items-center justify-between">
        <p className="font-serif text-base italic text-foreground">{label}</p>
        <button type="button" onClick={onClose} aria-label="Dismiss" className="rounded-full p-1 text-muted hover:text-foreground">
          <XIcon />
        </button>
      </div>
      {moment.widget === "snow_globe" && <SnowGlobe onShake={cue} />}
      {moment.widget === "diya_lighting" && <DiyaLighting onLight={cue} />}
      {moment.widget === "pongal_pot" && <PongalPot onPuff={cue} />}
    </div>
  );
}
