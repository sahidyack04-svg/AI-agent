export type ThemeChoice = "system" | "light" | "dark";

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
