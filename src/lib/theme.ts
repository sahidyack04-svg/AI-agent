export type ThemeChoice = "system" | "light" | "dark";
export type AccentChoice = "lavender" | "periwinkle" | "mauve" | "champagne";

export function applyTheme(theme: ThemeChoice) {
  const root = document.documentElement;
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}

export function persistTheme(theme: ThemeChoice) {
  localStorage.setItem("aira-theme", theme);
  fetch("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ theme }),
  }).catch(() => {});
}

export function setTheme(theme: ThemeChoice) {
  applyTheme(theme);
  persistTheme(theme);
}

// Theme Studio custom accent swatches — "lavender" is the stylesheet default
// (handled by clearing the inline override), the other three re-tint the
// primary gradient/CTA tokens. Light/dark variants are tuned the same way
// the stylesheet's own light/dark tokens are (brighter hue for dark
// surfaces), since this is an inline override on top of whichever theme is
// currently resolved.
const ACCENT_PRESETS: Record<Exclude<AccentChoice, "lavender">, { light: [string, string]; dark: [string, string] }> = {
  periwinkle: { light: ["#4a5aa0", "#6e7fbf"], dark: ["#9aaee8", "#b9c6f0"] },
  mauve: { light: ["#6b4a5f", "#8c6e82"], dark: ["#c79cb8", "#dcb9cf"] },
  champagne: { light: ["#a6824f", "#cbb088"], dark: ["#cbb088", "#e3cba0"] },
};

/** Exported so other theme-adjacent modules (e.g. seasonalSurface.ts) don't
 * duplicate the same light/dark resolution logic. */
export function resolvedIsDark(): boolean {
  const explicit = document.documentElement.getAttribute("data-theme");
  if (explicit === "dark") return true;
  if (explicit === "light") return false;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

export function applyAccent(accent: AccentChoice | null) {
  const root = document.documentElement.style;
  if (!accent || accent === "lavender") {
    root.removeProperty("--accent-sage");
    root.removeProperty("--accent-lavender");
    root.removeProperty("--accent-gradient");
    return;
  }
  const [sage, lavender] = resolvedIsDark() ? ACCENT_PRESETS[accent].dark : ACCENT_PRESETS[accent].light;
  root.setProperty("--accent-sage", sage);
  root.setProperty("--accent-lavender", lavender);
  root.setProperty("--accent-gradient", `linear-gradient(135deg, ${sage}, ${lavender})`);
}

export function persistAccent(accent: AccentChoice | null) {
  if (accent) localStorage.setItem("aira-accent", accent);
  else localStorage.removeItem("aira-accent");
  fetch("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accentColor: accent }),
  }).catch(() => {});
}

export function setAccent(accent: AccentChoice | null) {
  applyAccent(accent);
  persistAccent(accent);
}
