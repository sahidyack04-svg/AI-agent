"use client";

import { useEffect, useState } from "react";
import type { MomentConfig } from "@/lib/seasonalThemes";
import { daysUntilNext } from "@/lib/seasonalThemes";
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

function CountdownFireworks({ countdownTo, dateKey, onBurst }: { countdownTo?: { month: number; day: number }; dateKey: string; onBurst: () => void }) {
  const [burst, setBurst] = useState(0);
  const days = countdownTo ? daysUntilNext(countdownTo, dateKey) : null;

  function fire() {
    onBurst();
    setBurst((b) => b + 1);
  }

  const sparks = Array.from({ length: 12 }, (_, i) => ({
    angle: (i / 12) * 360,
    delay: (i * 0.03).toFixed(2),
    color: ["var(--season-champagne-light)", "var(--accent-periwinkle)", "var(--season-rose-red)"][i % 3],
  }));

  return (
    <div className="flex flex-col items-center gap-3 py-1">
      <p className="text-center text-sm text-foreground">
        {days === null ? "Happy New Year!" : days === 0 ? "It's New Year's Day!" : `${days} day${days === 1 ? "" : "s"} until the New Year`}
      </p>
      <button
        type="button"
        onClick={fire}
        aria-label="Set off a firework"
        className="relative flex h-24 w-24 items-center justify-center rounded-full border border-card-border"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--season-champagne-light)" strokeWidth="1.6">
          <path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8" strokeLinecap="round" />
        </svg>
        {burst > 0 &&
          sparks.map((s, i) => {
            const rad = (s.angle * Math.PI) / 180;
            const dx = Math.cos(rad) * 34;
            const dy = Math.sin(rad) * 34;
            return (
              <span key={`${burst}-${i}`} className="absolute left-1/2 top-1/2" style={{ transform: `translate(${dx}px, ${dy}px)` }}>
                <span
                  className="block h-1.5 w-1.5 rounded-full animate-sparkle-pop"
                  style={{ background: s.color, animationDelay: `${s.delay}s`, animationDuration: "0.9s" }}
                />
              </span>
            );
          })}
      </button>
      <p className="text-center text-xs text-text-secondary">Tap for a firework.</p>
    </div>
  );
}

function HeartBloom({ onBloom }: { onBloom: () => void }) {
  const [blooms, setBlooms] = useState(0);

  function bloom() {
    onBloom();
    setBlooms((b) => b + 1);
  }

  const bursts = Array.from({ length: 6 }, (_, i) => ({
    angle: (i / 6) * 360,
    color: i % 2 === 0 ? "var(--season-rose-red)" : "var(--accent-mauve)",
  }));

  return (
    <div className="flex flex-col items-center gap-2 py-1">
      <button type="button" onClick={bloom} aria-label="Bloom a heart" className="relative flex h-28 w-28 items-center justify-center">
        <svg key={blooms} width="52" height="52" viewBox="0 0 22 22" fill="none" className={blooms > 0 ? "animate-heart-bloom" : ""}>
          <path
            d="M11 19c-5.5-3.6-8.8-6.8-8.8-10.5a4.8 4.8 0 0 1 8.8-2.7 4.8 4.8 0 0 1 8.8 2.7c0 3.7-3.3 6.9-8.8 10.5Z"
            fill="var(--season-rose-red)"
            opacity="0.85"
          />
        </svg>
        {blooms > 0 &&
          bursts.map((b, i) => {
            const rad = (b.angle * Math.PI) / 180;
            const dx = Math.cos(rad) * 36;
            const dy = Math.sin(rad) * 36;
            return (
              <span key={`${blooms}-${i}`} className="absolute left-1/2 top-1/2" style={{ transform: `translate(${dx}px, ${dy}px)` }}>
                <span className="block animate-sparkle-pop" style={{ animationDuration: "0.8s" }}>
                  <svg width="9" height="9" viewBox="0 0 22 22" fill={b.color}>
                    <path d="M11 16c-4-2.6-6.4-5-6.4-7.6a3.5 3.5 0 0 1 6.4-2 3.5 3.5 0 0 1 6.4 2c0 2.6-2.4 5-6.4 7.6Z" />
                  </svg>
                </span>
              </span>
            );
          })}
      </button>
      <p className="text-center text-xs text-text-secondary">Tap the heart.</p>
    </div>
  );
}

function ColorSplash({ onSplash }: { onSplash: () => void }) {
  const [splashes, setSplashes] = useState(0);
  const COLORS = ["var(--season-rose-red)", "var(--season-holi-magenta)", "var(--season-diya-amber)", "var(--accent-periwinkle)", "var(--season-eid-emerald)"];

  function splash() {
    onSplash();
    setSplashes((s) => s + 1);
  }

  const dots = Array.from({ length: 16 }, (_, i) => ({
    angle: (i / 16) * 360 + (splashes % 2) * 11,
    distance: 28 + (i % 3) * 10,
    color: COLORS[i % COLORS.length],
    delay: (i * 0.02).toFixed(2),
  }));

  return (
    <div className="flex flex-col items-center gap-2 py-1">
      <button
        type="button"
        onClick={splash}
        aria-label="Splash some colour"
        className="relative flex h-28 w-28 items-center justify-center rounded-full border border-card-border"
      >
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--season-holi-magenta)" strokeWidth="1.5">
          <circle cx="12" cy="12" r="7" />
        </svg>
        {splashes > 0 &&
          dots.map((d, i) => {
            const rad = (d.angle * Math.PI) / 180;
            const dx = Math.cos(rad) * d.distance;
            const dy = Math.sin(rad) * d.distance;
            return (
              <span key={`${splashes}-${i}`} className="absolute left-1/2 top-1/2" style={{ transform: `translate(${dx}px, ${dy}px)` }}>
                <span
                  className="block h-2 w-2 rounded-full animate-sparkle-pop"
                  style={{ background: d.color, animationDelay: `${d.delay}s`, animationDuration: "0.9s" }}
                />
              </span>
            );
          })}
      </button>
      <p className="text-center text-xs text-text-secondary">Tap for a splash of colour.</p>
    </div>
  );
}

export default function MomentPopover({
  label,
  moment,
  dateKey,
  onClose,
}: {
  label: string;
  moment: MomentConfig;
  dateKey: string;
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
      {moment.widget === "countdown_fireworks" && <CountdownFireworks countdownTo={moment.countdownTo} dateKey={dateKey} onBurst={cue} />}
      {moment.widget === "heart_bloom" && <HeartBloom onBloom={cue} />}
      {moment.widget === "color_splash" && <ColorSplash onSplash={cue} />}
    </div>
  );
}
