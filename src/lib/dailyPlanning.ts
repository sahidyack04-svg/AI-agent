export type SuggestableTask = {
  id: number;
  title: string;
  priority: string; // "high" | "medium" | "low"
  dueTime: string | null;
  estimatedMinutes: number | null;
};

export type PlanSuggestion = { orderedIds: number[]; message: string };

const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

/**
 * Deterministic, rule-based ordering — never silently applied. The caller
 * (TodaysFocusPanel) always shows this as a proposal the user must accept,
 * edit, or reject; nothing here mutates stored task order.
 */
export function suggestOrder(tasks: SuggestableTask[]): PlanSuggestion {
  if (tasks.length === 0) return { orderedIds: [], message: "" };

  const sorted = [...tasks].sort((a, b) => {
    const pr = (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1);
    if (pr !== 0) return pr;
    if (a.dueTime && b.dueTime) return a.dueTime.localeCompare(b.dueTime);
    if (a.dueTime) return -1;
    if (b.dueTime) return 1;
    return (a.estimatedMinutes ?? 9999) - (b.estimatedMinutes ?? 9999);
  });

  const totalMinutes = sorted.reduce((s, t) => s + (t.estimatedMinutes ?? 0), 0);
  const names = sorted.slice(0, 3).map((t) => t.title);

  let message = `You have ${tasks.length} thing${tasks.length === 1 ? "" : "s"} planned today.`;
  if (names.length === 1) {
    message += ` I suggest starting with ${names[0]}.`;
  } else if (names.length > 1) {
    message += ` I suggest starting with ${names[0]}, then ${names.slice(1).join(", then ")}.`;
  }

  if (totalMinutes > 6 * 60) {
    message += " That's a lot to fit into one day — consider postponing something, or splitting it across tomorrow too.";
  } else if (totalMinutes > 90) {
    const hrs = Math.round((totalMinutes / 60) * 10) / 10;
    message += ` Estimated total: about ${hrs} hour${hrs === 1 ? "" : "s"} — take a short break between sessions.`;
  }

  return { orderedIds: sorted.map((t) => t.id), message };
}

export type ScheduleEntry = {
  taskId: number;
  title: string;
  startMinute: number; // minutes from the start of the available window
  durationMinutes: number;
  isBreak?: boolean;
};

export type DailyPlanProposal = {
  entries: ScheduleEntry[];
  unscheduledTaskIds: number[]; // didn't fit in the available time budget
  totalAllocatedMinutes: number;
  message: string;
};

const DEFAULT_TASK_MINUTES = 30;
const BREAK_AFTER_MINUTES = 90;
const BREAK_DURATION_MINUTES = 10;

/**
 * Allocates tasks into a realistic schedule within a fixed time budget,
 * starting from `nowMinuteOfDay` (minutes since local midnight "now" falls
 * on). Deterministic, pure, never auto-saved — the caller must show this as
 * a proposal and only persist it after explicit user confirmation.
 *
 * Tasks with a `dueTime` are treated as FIXED commitments: placed at their
 * exact clock time and never moved. Flexible (no dueTime) tasks fill the
 * gaps between fixed commitments in priority order — two tasks can never
 * occupy the same slot, and a fixed commitment is never silently shifted.
 */
export function proposeDailyPlan(tasks: SuggestableTask[], availableMinutes: number, nowMinuteOfDay = 0): DailyPlanProposal {
  if (tasks.length === 0) {
    return { entries: [], unscheduledTaskIds: [], totalAllocatedMinutes: 0, message: "No open tasks to plan — you're clear for today." };
  }
  if (availableMinutes <= 0) {
    return { entries: [], unscheduledTaskIds: tasks.map((t) => t.id), totalAllocatedMinutes: 0, message: "No time available to allocate." };
  }

  const windowEnd = nowMinuteOfDay + availableMinutes;

  // Fixed commitments: anchored at their real clock time, never moved — only
  // the portion that actually falls inside this planning window counts.
  const toMinuteOfDay = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
  };
  const fixed = tasks
    .filter((t) => t.dueTime != null)
    .map((t) => ({ task: t, start: toMinuteOfDay(t.dueTime!) }))
    .filter((f) => f.start != null && f.start >= nowMinuteOfDay && f.start < windowEnd)
    .sort((a, b) => a.start! - b.start!) as { task: SuggestableTask; start: number }[];

  const flexible = tasks.filter((t) => t.dueTime == null || !fixed.some((f) => f.task.id === t.id));
  const { orderedIds } = suggestOrder(flexible);
  const flexById = new Map(flexible.map((t) => [t.id, t]));
  const orderedFlexible = orderedIds.map((id) => flexById.get(id)!).filter(Boolean);

  // Build the list of free gaps between "now" and the window end, carved out
  // around each fixed commitment.
  const gaps: { start: number; end: number }[] = [];
  let cursor = nowMinuteOfDay;
  for (const f of fixed) {
    const duration = f.task.estimatedMinutes ?? DEFAULT_TASK_MINUTES;
    if (f.start > cursor) gaps.push({ start: cursor, end: f.start });
    cursor = Math.max(cursor, f.start + duration);
  }
  if (cursor < windowEnd) gaps.push({ start: cursor, end: windowEnd });

  const entries: ScheduleEntry[] = fixed.map((f) => ({
    taskId: f.task.id,
    title: f.task.title,
    startMinute: f.start,
    durationMinutes: f.task.estimatedMinutes ?? DEFAULT_TASK_MINUTES,
  }));
  const unscheduledTaskIds: number[] = [];
  let breakCounter = 0;

  for (const gap of gaps) {
    let gapCursor = gap.start;
    let sinceLastBreak = 0;
    while (orderedFlexible.length > 0) {
      const task = orderedFlexible[0];
      const duration = task.estimatedMinutes ?? DEFAULT_TASK_MINUTES;

      if (sinceLastBreak >= BREAK_AFTER_MINUTES && gapCursor + BREAK_DURATION_MINUTES < gap.end) {
        entries.push({ taskId: -(++breakCounter), title: "Short break", startMinute: gapCursor, durationMinutes: BREAK_DURATION_MINUTES, isBreak: true });
        gapCursor += BREAK_DURATION_MINUTES;
        sinceLastBreak = 0;
      }

      if (gapCursor + duration > gap.end) break; // doesn't fit in this gap — try the next one
      entries.push({ taskId: task.id, title: task.title, startMinute: gapCursor, durationMinutes: duration });
      gapCursor += duration;
      sinceLastBreak += duration;
      orderedFlexible.shift();
    }
  }
  unscheduledTaskIds.push(...orderedFlexible.map((t) => t.id));

  entries.sort((a, b) => a.startMinute - b.startMinute);
  const totalAllocatedMinutes = entries.filter((e) => !e.isBreak).reduce((s, e) => s + e.durationMinutes, 0);

  let message = `Scheduled ${entries.filter((e) => !e.isBreak).length} of ${tasks.length} task(s) into your ${availableMinutes}-minute window.`;
  if (unscheduledTaskIds.length > 0) {
    message += ` ${unscheduledTaskIds.length} didn't fit — consider postponing them or freeing up more time.`;
  }

  return { entries, unscheduledTaskIds, totalAllocatedMinutes, message };
}

/** Reliable manual fallback for turning free-text planning input into task
 * titles when the AI parser is unavailable or returns nothing usable. Splits
 * on newlines first (the natural unit when users list tasks one per line),
 * then on sentence-ending punctuation within a line. */
export function heuristicSplitTasks(raw: string): string[] {
  const lines = raw
    .split(/\r?\n/)
    .flatMap((line) => line.split(/(?<=[.;])\s+(?=[A-Z])/))
    .map((s) => s.replace(/^[-*•\d.)\s]+/, "").trim().replace(/[.;]+$/, ""))
    .filter((s) => s.length > 1);

  // de-dupe while preserving order
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  return out.slice(0, 20);
}
