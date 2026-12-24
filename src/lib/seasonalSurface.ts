import { resolvedIsDark } from "./theme";

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  if (full.length !== 6 || /[^0-9a-fA-F]/.test(full)) return null;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixHex(baseHex: string, tintHex: string, tintRatio: number): string | null {
  const base = hexToRgb(baseHex);
  const tint = hexToRgb(tintHex);
  if (!base || !tint) return null;
  const mix = (b: number, t: number) => Math.round(b * (1 - tintRatio) + t * tintRatio);
  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${toHex(mix(base[0], tint[0]))}${toHex(mix(base[1], tint[1]))}${toHex(mix(base[2], tint[2]))}`;
}

function hexToRgba(hex: string, alpha: number): string | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

// The stylesheet's own literal base values (see globals.css) — mixed with
// the active theme's tint rather than read live, since reading --card back
// out of getComputedStyle here would pick up a PREVIOUS inline override
// instead of the real stylesheet default on the second call.
const BASE = {
  light: { card: "#ffffff", cardSecondary: "#f0ebfa", cardBorder: "#d5c9ec" },
  dark: { card: "#1d1833", cardSecondary: "#251f3d", cardBorder: "#514078" },
};

// The sidebar is a constant piece of furniture across light/dark (see
// globals.css), so it only needs one base to mix against, not a light/dark
// pair.
const SIDEBAR_BASE = { bg: "#171329", active: "#3a2e52" };

/**
 * Tints every bg-card/bg-card-secondary/border-card-border surface in the
 * app toward the active season/festival's own tint color, plus a soft
 * glass blur — zero component edits, since every card-style surface
 * already reads these same CSS custom properties. Mirrors applyAccent's
 * inline-override technique in src/lib/theme.ts. Pass `undefined` (the
 * "default" theme has no tintVar) to clear back to the stylesheet's own
 * light/dark values.
 */
export function applySeasonalSurface(tintVar: string | undefined) {
  const root = document.documentElement.style;
  if (!tintVar) {
    root.removeProperty("--card");
    root.removeProperty("--card-secondary");
    root.removeProperty("--card-border");
    root.removeProperty("--surface-blur");
    root.removeProperty("--sidebar-bg");
    root.removeProperty("--sidebar-active-bg");
    root.removeProperty("--sidebar-bg-elevated");
    return;
  }

  const tintHex = getComputedStyle(document.documentElement).getPropertyValue(tintVar).trim();
  const base = resolvedIsDark() ? BASE.dark : BASE.light;

  const card = mixHex(base.card, tintHex, 0.08);
  const cardSecondary = mixHex(base.cardSecondary, tintHex, 0.14);
  const cardBorder = mixHex(base.cardBorder, tintHex, 0.3);
  const sidebarBg = mixHex(SIDEBAR_BASE.bg, tintHex, 0.14);
  const sidebarActive = mixHex(SIDEBAR_BASE.active, tintHex, 0.35);
  const sidebarElevated = hexToRgba(tintHex, 0.16);
  if (!card || !cardSecondary || !cardBorder || !sidebarBg || !sidebarActive || !sidebarElevated) return; // tintHex unresolved (SSR edge case) — leave stylesheet defaults

  root.setProperty("--card", card);
  root.setProperty("--card-secondary", cardSecondary);
  root.setProperty("--card-border", cardBorder);
  root.setProperty("--surface-blur", "blur(10px)");
  root.setProperty("--sidebar-bg", sidebarBg);
  root.setProperty("--sidebar-active-bg", sidebarActive);
  root.setProperty("--sidebar-bg-elevated", sidebarElevated);
}
