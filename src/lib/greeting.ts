/**
 * Single source of truth for time-of-day greetings, used by the dashboard
 * header and the daily check-in card alike so the wording never disagrees
 * with the device's actual local clock.
 *
 * 5:00–11:59  morning
 * 12:00–16:59 afternoon
 * 17:00–20:59 evening
 * 21:00–4:59  night
 */
export type GreetingPeriod = "morning" | "afternoon" | "evening" | "night";

export function greetingPeriod(hour: number): GreetingPeriod {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

const GREETING_WORD: Record<GreetingPeriod, string> = {
  morning: "Good morning",
  afternoon: "Good afternoon",
  evening: "Good evening",
  night: "Good night",
};

export function greetingWord(hour: number): string {
  return GREETING_WORD[greetingPeriod(hour)];
}

/** "Good morning, Priya" / "Good night" (no trailing comma/name if none given). */
export function greetingWithName(hour: number, name: string | null): string {
  return name ? `${greetingWord(hour)}, ${name}` : greetingWord(hour);
}
