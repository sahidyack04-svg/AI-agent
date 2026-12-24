"use client";

import { useEffect, useRef, useState } from "react";
import { useActiveSeasonalTheme } from "@/hooks/useActiveSeasonalTheme";
import { useSettings } from "@/hooks/useSettings";
import { playCue } from "@/lib/celebrationSound";
import { XIcon } from "@/components/icons";

function dismissKey(dateKey: string) {
  return `aira-birthday-dismissed-${dateKey}`;
}

const PARTY_COLORS = ["var(--accent-lavender)", "var(--accent-champagne)", "var(--accent-periwinkle)", "var(--accent-mauve)", "var(--season-rose-red)"];

function seededBalloons(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    left: 6 + ((i * 11) % 88),
    color: PARTY_COLORS[i % PARTY_COLORS.length],
    duration: (7 + ((i * 0.6) % 4)).toFixed(1),
    delay: ((i * 0.9) % 6).toFixed(1),
    tilt: i % 2 === 0 ? -5 : 5,
  }));
}
const BALLOONS = seededBalloons(9);

function seededConfetti(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    left: (i * 23) % 100,
    delay: ((i * 0.31) % 2).toFixed(2),
    duration: (3 + ((i * 0.47) % 2)).toFixed(2),
    color: PARTY_COLORS[i % PARTY_COLORS.length],
    size: 6 + (i % 4) * 2,
  }));
}
const CONFETTI = seededConfetti(18);

function Balloon({ data, onPop }: { data: (typeof BALLOONS)[number]; onPop: (e: React.MouseEvent) => void }) {
  return (
    <button
      type="button"
      onClick={onPop}
      aria-label="Pop balloon"
      className="animate-balloon-rise absolute bottom-[-15%]"
      style={
        {
          left: `${data.left}%`,
          "--balloon-duration": `${data.duration}s`,
          "--balloon-delay": `${data.delay}s`,
          "--balloon-tilt": `${data.tilt}deg`,
          "--balloon-tilt-end": `${-data.tilt}deg`,
        } as React.CSSProperties
      }
    >
      <svg width="40" height="56" viewBox="0 0 40 56" fill="none">
        <ellipse cx="20" cy="20" rx="18" ry="20" fill={data.color} opacity="0.88" />
        <path d="M20 40l-4 6 4-2 4 2z" fill={data.color} opacity="0.7" />
        <line x1="20" y1="44" x2="20" y2="56" stroke={data.color} strokeWidth="1" opacity="0.5" />
      </svg>
    </button>
  );
}

function CakeIllustration({ lit, onToggleCandle }: { lit: boolean; onToggleCandle: () => void }) {
  return (
    <button type="button" onClick={onToggleCandle} aria-label={lit ? "Blow out the candle" : "Light the candle again"} className="mx-auto block">
      <svg width="96" height="86" viewBox="0 0 96 86" fill="none">
        <rect x="14" y="48" width="68" height="28" rx="4" fill="var(--card-secondary)" stroke="var(--accent-sage)" strokeWidth="1.3" />
        <rect x="24" y="30" width="48" height="22" rx="4" fill="var(--card-secondary)" stroke="var(--accent-sage)" strokeWidth="1.3" />
        <path d="M14 48c6-4 10-4 16 0s10 4 16 0 10-4 16 0 10-4 16 0" stroke="var(--accent-champagne)" strokeWidth="1.3" fill="none" />
        <path d="M24 30c4-3 7-3 11 0s7 3 11 0 7-3 11 0" stroke="var(--accent-champagne)" strokeWidth="1.1" fill="none" />
        <rect x="46" y="14" width="4" height="16" rx="1.5" fill="var(--accent-champagne)" />
        {lit ? (
          <ellipse cx="48" cy="10" rx="3.2" ry="5" fill="var(--season-diya-amber)" className="animate-glow-flicker" />
        ) : (
          <path d="M45 8c1 2 1 4-.5 6" stroke="var(--text-muted)" strokeWidth="1" strokeLinecap="round" opacity="0.6" className="animate-steam" />
        )}
      </svg>
    </button>
  );
}

function GiftBox({ opened, onOpen }: { opened: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={opened ? "Gift opened" : "Open your gift"}
      disabled={opened}
      className="mx-auto block disabled:cursor-default"
    >
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
        <rect x="10" y="28" width="44" height="28" rx="3" fill="var(--card-secondary)" stroke="var(--accent-mauve)" strokeWidth="1.4" />
        <rect
          x="10"
          y="20"
          width="44"
          height="10"
          rx="2"
          fill="var(--accent-mauve)"
          opacity={opened ? 0.3 : 0.9}
          style={{
            transformOrigin: "32px 30px",
            transition: "transform 0.4s ease, opacity 0.4s ease",
            transform: opened ? "translateY(-14px) rotate(-18deg)" : "none",
          }}
        />
        <rect x="29" y="16" width="6" height="40" fill="var(--accent-champagne)" />
        <path d="M32 16c-6-10 4-14 4-4M32 16c6-10-4-14-4-4" stroke="var(--accent-champagne)" strokeWidth="1.4" fill="none" />
      </svg>
    </button>
  );
}

function CakeReplayGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="4" y="13" width="16" height="7" rx="1.4" />
      <path d="M4 13c2-1.4 3-1.4 5 0s3 1.4 5 0 3-1.4 5 0" />
      <rect x="11" y="4" width="2" height="5" />
      <circle cx="12" cy="3" r="1" fill="currentColor" />
    </svg>
  );
}

/**
 * An independent, additive celebration — unlike the calendar Moments (tied
 * to the shared seasonal theme), a birthday is personal, so it can show
 * alongside whatever festival happens to be active that day. Deliberately
 * bigger than the other Moments (rising poppable balloons, a cake and gift
 * to interact with, confetti) since the user explicitly wants this one to
 * feel like a genuine celebration — but it's still dismissible at any
 * time, only triggers automatically once per day, and leaves a small
 * replay affordance so it's never lost, not forced.
 */
export default function BirthdayMoment() {
  const { settings } = useSettings();
  const active = useActiveSeasonalTheme();
  const [dismissed, setDismissed] = useState(true);
  const [previewing, setPreviewing] = useState(false);
  const [poppedIds, setPoppedIds] = useState<Set<number>>(new Set());
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number }[]>([]);
  const [giftOpened, setGiftOpened] = useState(false);
  const [candleLit, setCandleLit] = useState(true);
  const burstCounter = useRef(0);

  const isBirthdayToday = Boolean(settings.momentsEnabled && settings.birthday && active && active.dateKey.slice(5) === settings.birthday);

  useEffect(() => {
    if (!isBirthdayToday || !active) return;
    setDismissed(localStorage.getItem(dismissKey(active.dateKey)) === "1");
  }, [isBirthdayToday, active]);

  useEffect(() => {
    function onPreview() {
      setDismissed(false);
      setPreviewing(true);
      setPoppedIds(new Set());
      setGiftOpened(false);
      setCandleLit(true);
    }
    window.addEventListener("aira-preview-birthday", onPreview);
    return () => window.removeEventListener("aira-preview-birthday", onPreview);
  }, []);

  if (!settings.momentsEnabled) return null;

  const visible = (isBirthdayToday && !dismissed) || previewing;

  function cue() {
    if (settings.celebrationSoundEnabled) playCue("chime");
  }

  function popBalloon(id: number, e: React.MouseEvent) {
    cue();
    setPoppedIds((prev) => new Set(prev).add(id));
    const burstId = burstCounter.current++;
    const { clientX, clientY } = e;
    setBursts((prev) => [...prev, { id: burstId, x: clientX, y: clientY }]);
    setTimeout(() => setBursts((prev) => prev.filter((b) => b.id !== burstId)), 1000);
  }

  function openGift() {
    cue();
    setGiftOpened(true);
  }

  function close() {
    if (active) localStorage.setItem(dismissKey(active.dateKey), "1");
    setDismissed(true);
    setPreviewing(false);
  }

  const name = settings.userName?.trim() || "there";

  return (
    <>
      {visible && (
        <div role="dialog" aria-label="Birthday celebration" className="fixed inset-0 z-50 overflow-hidden">
          <div className="absolute inset-0 bg-[rgba(23,19,41,0.55)]" onClick={close} />

          {BALLOONS.filter((b) => !poppedIds.has(b.id)).map((b) => (
            <Balloon key={b.id} data={b} onPop={(e) => popBalloon(b.id, e)} />
          ))}

          {bursts.map((burst) => (
            <div key={burst.id} className="pointer-events-none fixed z-50" style={{ left: burst.x, top: burst.y }}>
              {Array.from({ length: 7 }).map((_, i) => {
                const angle = (i / 7) * 360;
                const rad = (angle * Math.PI) / 180;
                const dx = Math.cos(rad) * 26;
                const dy = Math.sin(rad) * 26;
                return (
                  <span key={i} className="absolute" style={{ transform: `translate(${dx}px, ${dy}px)` }}>
                    <span className="block animate-sparkle-pop" style={{ animationDuration: "0.8s" }}>
                      <svg width="8" height="8" viewBox="0 0 24 24" fill={PARTY_COLORS[i % PARTY_COLORS.length]}>
                        <path d="M12 0l2 10 10 2-10 2-2 10-2-10-10-2 10-2Z" />
                      </svg>
                    </span>
                  </span>
                );
              })}
            </div>
          ))}

          {CONFETTI.map((c, i) => (
            <span
              key={i}
              className="animate-petal-fall absolute top-0 rounded-[2px]"
              style={{
                left: `${c.left}%`,
                width: c.size,
                height: c.size * 1.4,
                background: c.color,
                animationDelay: `${c.delay}s`,
                animationDuration: `${c.duration}s`,
                borderRadius: "40% 60% 60% 40%",
              }}
            />
          ))}

          <div
            className="absolute left-1/2 top-1/2 w-[min(90vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-card-border bg-card px-6 py-7 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" onClick={close} aria-label="Close" className="absolute right-3 top-3 rounded-full p-1 text-muted hover:text-foreground">
              <XIcon />
            </button>

            <CakeIllustration lit={candleLit} onToggleCandle={() => setCandleLit((v) => !v)} />

            <p className="mt-3 font-serif text-2xl italic text-foreground">Happy Birthday, {name}!</p>
            <p className="mt-1 text-sm text-text-secondary">Wishing you a day as wonderful as you are.</p>

            <div className="mt-5">
              <GiftBox opened={giftOpened} onOpen={openGift} />
              {giftOpened && <p className="mt-2 text-sm italic text-muted-gold">Here&apos;s to another wonderful year, from AIRA.</p>}
            </div>
          </div>
        </div>
      )}

      {isBirthdayToday && dismissed && !previewing && (
        <button
          type="button"
          onClick={() => setDismissed(false)}
          aria-label="Replay birthday celebration"
          className="fixed bottom-5 left-5 z-20 flex h-12 w-12 items-center justify-center rounded-full border border-card-border bg-card text-foreground shadow-lg transition-transform hover:scale-105"
        >
          <CakeReplayGlyph />
        </button>
      )}
    </>
  );
}
