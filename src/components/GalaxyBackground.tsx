"use client";

import { useEffect, useState } from "react";

type Intensity = "off" | "low" | "medium" | "high";
type Star = { key: number; top: number; left: number; size: number; duration: number; delay: number; max: number };

const STAR_COUNT: Record<Intensity, number> = { off: 0, low: 40, medium: 90, high: 160 };

function generateStars(count: number): Star[] {
  return Array.from({ length: count }, (_, i) => ({
    key: i,
    top: Math.random() * 100,
    left: Math.random() * 100,
    size: Math.random() * 2 + 1,
    duration: Math.random() * 3 + 2,
    delay: Math.random() * 4,
    max: Math.random() * 0.5 + 0.5,
  }));
}

function readIsDark(): boolean {
  if (typeof document === "undefined") return false;
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "dark") return true;
  if (attr === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export default function GalaxyBackground() {
  const [mounted, setMounted] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [intensity, setIntensity] = useState<Intensity>("medium");
  const [stars, setStars] = useState<Star[]>([]);

  useEffect(() => {
    setMounted(true);
    setIsDark(readIsDark());
    fetch("/api/settings")
      .then((r) => r.json())
      .then((s: { galaxyIntensity?: Intensity }) => {
        if (s.galaxyIntensity) setIntensity(s.galaxyIntensity);
      })
      .catch(() => {});

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSchemeChange = () => setIsDark(readIsDark());
    mq.addEventListener("change", onSchemeChange);

    const observer = new MutationObserver(() => setIsDark(readIsDark()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    return () => {
      mq.removeEventListener("change", onSchemeChange);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    setStars(generateStars(STAR_COUNT[intensity]));
  }, [intensity]);

  if (!mounted || intensity === "off" || !isDark) {
    return <div className="galaxy-bg" aria-hidden />;
  }

  return (
    <div className="galaxy-bg" aria-hidden>
      <div
        className="galaxy-nebula"
        style={{
          top: "-10%",
          left: "-5%",
          width: "55%",
          height: "55%",
          background: "radial-gradient(circle, rgba(91,139,255,0.18), transparent 70%)",
        }}
      />
      <div
        className="galaxy-nebula"
        style={{
          bottom: "-15%",
          right: "-10%",
          width: "60%",
          height: "60%",
          background: "radial-gradient(circle, rgba(167,139,250,0.16), transparent 70%)",
          animationDelay: "6s",
        }}
      />
      {stars.map((s) => (
        <span
          key={s.key}
          className="galaxy-star"
          style={{
            top: `${s.top}%`,
            left: `${s.left}%`,
            width: s.size,
            height: s.size,
            ["--star-duration" as string]: `${s.duration}s`,
            ["--star-delay" as string]: `${s.delay}s`,
            ["--star-max" as string]: s.max,
          }}
        />
      ))}
    </div>
  );
}
