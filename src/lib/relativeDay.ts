import { addDays, localDateKey, parseDateKey, startOfLocalDay } from "./dateKey";

/**
 * "Today" / "Tomorrow" / "Day after tomorrow" / "Due in N days" / "Overdue",
 * computed purely from calendar-day differences (never from an LLM) so a
 * day-after-tomorrow item can never be mislabeled as due tomorrow or today.
 */
export function relativeDayLabel(target: Date, now: Date = new Date()): string {
  const todayStart = startOfLocalDay(now);
  const targetStart = startOfLocalDay(target);
  const diffDays = Math.round((targetStart.getTime() - todayStart.getTime()) / 86_400_000);

  if (diffDays < 0) return "Overdue";
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays === 2) return "Day after tomorrow";
  if (diffDays <= 7) return `Due in ${diffDays} days`;
  return target.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** "Today · 6:00 PM" style combined label for a precise date+time value. */
export function relativeDayTimeLabel(target: Date, now: Date = new Date()): string {
  const day = relativeDayLabel(target, now);
  const time = target.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${day} · ${time}`;
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Next occurrence of a named weekday, always strictly after today (never
 * today itself) — "postpone until Friday" means a future Friday, not "is it
 * Friday right now". Returns null for an unrecognized name. */
export function nextWeekday(from: Date, weekdayName: string): Date | null {
  const target = WEEKDAYS.indexOf(weekdayName.trim().toLowerCase());
  if (target < 0) return null;
  let d = addDays(startOfLocalDay(from), 1);
  for (let i = 0; i < 7; i++) {
    if (d.getDay() === target) return d;
    d = addDays(d, 1);
  }
  return null; // unreachable, but keeps the return type honest
}

/**
 * Deterministic date resolution shared by reminders and task rescheduling —
 * the model only classifies WHICH day was meant (relative_days / weekday /
 * specific_date); the actual Date is always computed here in code, never
 * trusted from LLM arithmetic.
 */
export function resolveRelativeDate(
  now: Date,
  opts: { relativeDays?: number; weekday?: string | null; specificDate?: string | null },
): Date {
  if (opts.specificDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.specificDate)) {
    return parseDateKey(opts.specificDate);
  }
  if (opts.weekday) {
    const resolved = nextWeekday(now, opts.weekday);
    if (resolved) return resolved;
  }
  const days = Number.isFinite(opts.relativeDays) ? Math.round(opts.relativeDays as number) : 0;
  return addDays(startOfLocalDay(now), days);
}

export { addDays, localDateKey, parseDateKey, startOfLocalDay };
