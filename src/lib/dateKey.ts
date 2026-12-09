/** "YYYY-MM-DD" in the server process's local timezone — the single-user,
 * localhost nature of this app means that's the user's own timezone. */
export function localDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function startOfLocalDay(d: Date = new Date()): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * "YYYY-MM-DD" in a specific IANA timezone (e.g. "Asia/Kolkata") when one is
 * given — used for streaks, where the whole point is counting calendar days
 * correctly for that person. Falls back to localDateKey (server-local) when
 * no timezone is set, since most of this app doesn't have per-user timezone
 * data yet; an invalid/unrecognized timezone string also falls back rather
 * than throwing.
 */
export function userDateKey(d: Date, timezone: string | null | undefined): string {
  if (!timezone) return localDateKey(d);
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (y && m && day) return `${y}-${m}-${day}`;
  } catch {
    // unrecognized timezone string — fall through to server-local
  }
  return localDateKey(d);
}
