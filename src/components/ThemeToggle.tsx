"use client";

import { useEffect, useState } from "react";
import { applyTheme, setTheme, type ThemeChoice } from "@/lib/theme";

export default function ThemeToggle() {
  const [theme, setLocalTheme] = useState<ThemeChoice>("system");

  useEffect(() => {
    const stored = localStorage.getItem("aira-theme") as ThemeChoice | null;
    if (stored) {
      setLocalTheme(stored);
      applyTheme(stored);
      return;
    }
    fetch("/api/settings")
      .then((r) => r.json())
      .then((s: { theme?: ThemeChoice }) => {
        const dbTheme = s.theme ?? "system";
        setLocalTheme(dbTheme);
        applyTheme(dbTheme);
        localStorage.setItem("aira-theme", dbTheme);
      })
      .catch(() => {});
  }, []);

  function cycleTheme() {
    const order: ThemeChoice[] = ["system", "light", "dark"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setLocalTheme(next);
    setTheme(next);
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
