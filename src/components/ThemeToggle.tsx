"use client";

import { useEffect, useState } from "react";
import { applyAccent, applyTheme, setTheme, type AccentChoice, type ThemeChoice } from "@/lib/theme";

function currentAccent(): AccentChoice | null {
  return (localStorage.getItem("aira-accent") as AccentChoice | null) ?? null;
}

export default function ThemeToggle() {
  const [theme, setLocalTheme] = useState<ThemeChoice>("system");

  useEffect(() => {
    const stored = localStorage.getItem("aira-theme") as ThemeChoice | null;
    if (stored) {
      setLocalTheme(stored);
      applyTheme(stored);
      applyAccent(currentAccent());
      return;
    }
    fetch("/api/settings")
      .then((r) => r.json())
      .then((s: { theme?: ThemeChoice; accentColor?: AccentChoice | null }) => {
        const dbTheme = s.theme ?? "system";
        setLocalTheme(dbTheme);
        applyTheme(dbTheme);
        localStorage.setItem("aira-theme", dbTheme);
        if (s.accentColor) localStorage.setItem("aira-accent", s.accentColor);
        applyAccent(s.accentColor ?? currentAccent());
      })
      .catch(() => {});
  }, []);

  function cycleTheme() {
    const order: ThemeChoice[] = ["system", "light", "dark"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setLocalTheme(next);
    setTheme(next);
    // The accent override is tuned per resolved light/dark mode, so it must
    // be recomputed whenever the mode changes, not just when it's chosen.
    applyAccent(currentAccent());
  }

  const label = theme === "system" ? "Auto" : theme === "light" ? "Light" : "Dark";

  return (
    <button
      onClick={cycleTheme}
      className="rounded-full border border-card-border bg-card px-3 py-1.5 text-sm text-muted hover:text-foreground transition-colors"
      title="Cycle theme: Auto / Light / Dark"
    >
      {label}
    </button>
  );
}
